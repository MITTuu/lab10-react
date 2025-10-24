import React, { useState, useEffect } from 'react';
import './Products.css';

const API_BASE_URL = 'http://localhost:3000/api';
const API_KEY = 'mi_api_key_secreta';

const Products = () => {
  const [allProducts, setAllProducts] = useState([]);
  const [displayProducts, setDisplayProducts] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [format, setFormat] = useState('json');
  const [sortBy, setSortBy] = useState('name:asc');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [showRaw, setShowRaw] = useState(false);
  const [rawData, setRawData] = useState('');

  useEffect(() => {
    fetchAllProducts();
  }, [format]);

  useEffect(() => {
    updateDisplayProducts();
  }, [allProducts, sortBy, currentPage, pageSize]);

  const fetchAllProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const acceptHeader = format === 'json' ? 'application/json' : 'application/xml';
      
      const firstResponse = await fetch(
        `${API_BASE_URL}/products?page=1&limit=1`,
        {
          headers: { 'x-api-key': API_KEY, 'Accept': acceptHeader }
        }
      );

      if (!firstResponse.ok) throw new Error(`Error ${firstResponse.status}: ${firstResponse.statusText}`);

      const firstContentType = firstResponse.headers.get('content-type');
      let totalCount = 0;

      if (firstContentType && firstContentType.includes('xml')) {
        const xmlText = await firstResponse.text();
        console.log('Primera respuesta XML:', xmlText); // Debug
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
        const paginationNode = xmlDoc.getElementsByTagName('pagination')[0];
        totalCount = parseInt(paginationNode?.getElementsByTagName('total')[0]?.textContent || 0);
      } else {
        const data = await firstResponse.json();
        totalCount = data.pagination?.total || 0;
      }

      setTotal(totalCount);

      // Fetch all products
      const response = await fetch(
        `${API_BASE_URL}/products?page=1&limit=${totalCount || 100}`,
        {
          headers: { 'x-api-key': API_KEY, 'Accept': acceptHeader }
        }
      );

      if (!response.ok) throw new Error(`Error ${response.status}: ${response.statusText}`);

      const contentType = response.headers.get('content-type');

      if (contentType && contentType.includes('xml')) {
        const xmlText = await response.text();
        console.log('Segunda respuesta XML:', xmlText); // Debug
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlText, 'text/xml');
        
        // Verificar errores de parsing
        const parserError = xmlDoc.getElementsByTagName('parsererror');
        if (parserError.length > 0) {
          throw new Error('Error parsing XML: ' + parserError[0].textContent);
        }

        // Buscar el nodo de datos
        let dataNode = xmlDoc.getElementsByTagName('data')[0];
        let productsArray = [];

        if (dataNode) {
          // Si hay un nodo "data", buscar productos dentro
          const productNodes = Array.from(dataNode.children);
          productsArray = productNodes.map(node => {
            // Si es un array de productos
            if (node.nodeName.toLowerCase() === 'products' || node.nodeName === '0' || !isNaN(node.nodeName)) {
              return {
                id: node.getElementsByTagName('id')[0]?.textContent,
                name: node.getElementsByTagName('name')[0]?.textContent,
                sku: node.getElementsByTagName('sku')[0]?.textContent,
                price: parseFloat(node.getElementsByTagName('price')[0]?.textContent || 0),
                stock: parseInt(node.getElementsByTagName('stock')[0]?.textContent || 0),
                category: node.getElementsByTagName('category')[0]?.textContent
              };
            }
            return null;
          }).filter(p => p !== null);
        }

        // Si no encontró productos en "data", buscar directamente
        if (productsArray.length === 0) {
          const allNodes = xmlDoc.getElementsByTagName('*');
          for (let i = 0; i < allNodes.length; i++) {
            const node = allNodes[i];
            if (node.getElementsByTagName('id').length > 0 && 
                node.getElementsByTagName('name').length > 0 &&
                node.getElementsByTagName('sku').length > 0) {
              productsArray.push({
                id: node.getElementsByTagName('id')[0]?.textContent,
                name: node.getElementsByTagName('name')[0]?.textContent,
                sku: node.getElementsByTagName('sku')[0]?.textContent,
                price: parseFloat(node.getElementsByTagName('price')[0]?.textContent || 0),
                stock: parseInt(node.getElementsByTagName('stock')[0]?.textContent || 0),
                category: node.getElementsByTagName('category')[0]?.textContent
              });
            }
          }
        }

        console.log('Productos parseados del XML:', productsArray); // Debug
        setAllProducts(productsArray);
      } else {
        const data = await response.json();
        setAllProducts(data.data || []);
      }
    } catch (err) {
      console.error('Error completo:', err); // Debug
      setError(err.message);
      setAllProducts([]);
    } finally {
      setLoading(false);
    }
  };

  const updateDisplayProducts = () => {
    const [field, order] = sortBy.split(':');
    const sorted = [...allProducts].sort((a, b) => {
      let aVal = a[field];
      let bVal = b[field];
      if (field === 'price') {
        aVal = parseFloat(aVal) || 0;
        bVal = parseFloat(bVal) || 0;
      } else {
        aVal = (aVal || '').toString().toLowerCase();
        bVal = (bVal || '').toString().toLowerCase();
      }
      return order === 'asc' ? (aVal > bVal ? 1 : -1) : (aVal < bVal ? 1 : -1);
    });

    const totalPagesCalc = Math.ceil(sorted.length / pageSize);
    setTotalPages(totalPagesCalc);

    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    const pageProducts = sorted.slice(startIndex, endIndex);
    
    setDisplayProducts(pageProducts);
  };

  const fetchProductDetail = async (id) => {
    setDetailLoading(true);
    setDetailError(null);
    setShowRaw(false);
    try {
      const acceptHeader = format === 'json' ? 'application/json' : 'application/xml';
      const response = await fetch(`${API_BASE_URL}/products/${id}`, {
        headers: { 'x-api-key': API_KEY, 'Accept': acceptHeader }
      });

      if (!response.ok) throw new Error(`Error ${response.status}: ${response.statusText}`);

      const contentType = response.headers.get('content-type');
      const rawText = await response.text();
      setRawData(rawText);

      if (contentType && contentType.includes('xml')) {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(rawText, 'text/xml');
        const dataNode = xmlDoc.getElementsByTagName('data')[0];
        const product = {
          id: dataNode.getElementsByTagName('id')[0]?.textContent,
          name: dataNode.getElementsByTagName('name')[0]?.textContent,
          sku: dataNode.getElementsByTagName('sku')[0]?.textContent,
          price: parseFloat(dataNode.getElementsByTagName('price')[0]?.textContent || 0),
          stock: parseInt(dataNode.getElementsByTagName('stock')[0]?.textContent || 0),
          category: dataNode.getElementsByTagName('category')[0]?.textContent,
          description: dataNode.getElementsByTagName('description')[0]?.textContent,
          createdAt: dataNode.getElementsByTagName('createdAt')[0]?.textContent,
          updatedAt: dataNode.getElementsByTagName('updatedAt')[0]?.textContent
        };
        setSelectedProduct(product);
      } else {
        const data = JSON.parse(rawText);
        setSelectedProduct(data.data);
      }
    } catch (err) {
      setDetailError(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleFormatChange = (newFormat) => {
    setFormat(newFormat);
    setCurrentPage(1);
  };

  const handlePageSizeChange = (newSize) => {
    setPageSize(parseInt(newSize));
    setCurrentPage(1);
  };

  const handleSortChange = (newSort) => {
    setSortBy(newSort);
    setCurrentPage(1);
  };

  const closeModal = () => {
    setSelectedProduct(null);
    setRawData('');
    setShowRaw(false);
  };

  const formatRawData = () => {
    if (format === 'json') {
      try {
        return JSON.stringify(JSON.parse(rawData), null, 2);
      } catch {
        return rawData;
      }
    }
    return rawData;
  };

  return (
    <div className="products-container">
      <header className="products-header">
        <h1 className="products-title">Catálogo de Productos</h1>
      </header>

      <div className="products-controls">
        <div className="control-group">
          <label className="control-label">Formato:</label>
          <select 
            className="control-select" 
            value={format} 
            onChange={(e) => handleFormatChange(e.target.value)}
          >
            <option value="json">JSON</option>
            <option value="xml">XML</option>
          </select>
        </div>

        <div className="control-group">
          <label className="control-label">Productos por página:</label>
          <select 
            className="control-select" 
            value={pageSize} 
            onChange={(e) => handlePageSizeChange(e.target.value)}
          >
            <option value="6">6</option>
            <option value="12">12</option>
            <option value="24">24</option>
            <option value="48">48</option>
          </select>
        </div>

        <div className="control-group">
          <label className="control-label">Ordenar por:</label>
          <select 
            className="control-select" 
            value={sortBy} 
            onChange={(e) => handleSortChange(e.target.value)}
          >
            <option value="name:asc">Nombre (A-Z)</option>
            <option value="name:desc">Nombre (Z-A)</option>
            <option value="price:asc">Precio (menor a mayor)</option>
            <option value="price:desc">Precio (mayor a menor)</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="error-box" role="alert">
          <strong>Error:</strong> {error}
          <button className="retry-button" onClick={fetchAllProducts}>
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <div className="products-grid">
          {[...Array(pageSize)].map((_, i) => (
            <div key={i} className="product-skeleton">
              <div className="skeleton-title"></div>
              <div className="skeleton-text"></div>
              <div className="skeleton-text"></div>
            </div>
          ))}
        </div>
      ) : displayProducts.length === 0 ? (
        <div className="empty-state">
          <p className="empty-text">No hay productos para mostrar.</p>
        </div>
      ) : (
        <div className="products-grid">
          {displayProducts.map((product) => (
            <div 
              key={product.id} 
              className="product-card"
              onClick={() => fetchProductDetail(product.id)}
            >
              <h3 className="card-title">{product.name}</h3>
              <p className="card-sku">SKU: {product.sku}</p>
              <p className="card-price">${product.price?.toFixed(2)}</p>
            </div>
          ))}
        </div>
      )}

      {!loading && !error && displayProducts.length > 0 && (
        <div className="pagination">
          <button 
            className={`page-button ${currentPage === 1 ? 'disabled' : ''}`}
            onClick={() => setCurrentPage(p => p - 1)}
            disabled={currentPage === 1}
          >
            ← Anterior
          </button>
          
          <span className="page-info">
            Página {currentPage} de {totalPages} ({total} productos totales)
          </span>
          
          <button 
            className={`page-button ${currentPage === totalPages ? 'disabled' : ''}`}
            onClick={() => setCurrentPage(p => p + 1)}
            disabled={currentPage === totalPages}
          >
            Siguiente →
          </button>
        </div>
      )}

      {selectedProduct && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            {detailLoading ? (
              <div className="modal-content">
                <div className="product-skeleton">
                  <div className="skeleton-title"></div>
                  <div className="skeleton-text"></div>
                  <div className="skeleton-text"></div>
                  <div className="skeleton-text"></div>
                </div>
              </div>
            ) : detailError ? (
              <div className="modal-content">
                <div className="error-box" role="alert">
                  <strong>Error al cargar detalle:</strong> {detailError}
                </div>
              </div>
            ) : (
              <>
                <div className="modal-header">
                  <h2 className="modal-title">
                    {showRaw ? 'Vista Raw' : 'Detalle del Producto'}
                  </h2>
                  <div className="modal-actions">
                    <button 
                      className="toggle-button"
                      onClick={() => setShowRaw(!showRaw)}
                    >
                      {showRaw ? 'Vista Normal' : 'Vista Raw'}
                    </button>
                    <button className="close-button" onClick={closeModal}>
                      ✕
                    </button>
                  </div>
                </div>

                <div className="modal-content">
                  {showRaw ? (
                    <pre className="raw-data">{formatRawData()}</pre>
                  ) : (
                    <div className="product-detail">
                      <div className="detail-row">
                        <strong>Nombre:</strong> {selectedProduct.name}
                      </div>
                      <div className="detail-row">
                        <strong>SKU:</strong> {selectedProduct.sku}
                      </div>
                      <div className="detail-row">
                        <strong>Precio:</strong> ${selectedProduct.price?.toFixed(2)}
                      </div>
                      <div className="detail-row">
                        <strong>Stock:</strong> {selectedProduct.stock} unidades
                      </div>
                      <div className="detail-row">
                        <strong>Categoría:</strong> {selectedProduct.category}
                      </div>
                      {selectedProduct.description && (
                        <div className="detail-row">
                          <strong>Descripción:</strong> {selectedProduct.description}
                        </div>
                      )}
                      <div className="detail-row">
                        <strong>Creado:</strong> {new Date(selectedProduct.createdAt).toLocaleString()}
                      </div>
                      <div className="detail-row">
                        <strong>Actualizado:</strong> {new Date(selectedProduct.updatedAt).toLocaleString()}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Products;