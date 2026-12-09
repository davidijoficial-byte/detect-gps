/* DETECT GPS — descarga de cartografía vectorial por zonas.
   Guarda en Cache Storage los tiles y recursos del estilo visibles en un área.
   La disponibilidad depende de la cuota que conceda el navegador/dispositivo. */
(function () {
  const CACHE_NAME = 'detect-gps-offline-map-v1';
  const STYLE_URL = 'https://tiles.openfreemap.org/styles/dark';
  const MAX_TILES = 1800;
  const MIN_ZOOM = 8;
  const MAX_ZOOM = 16;

  const tileX = (lon, z) => Math.floor((lon + 180) / 360 * Math.pow(2, z));
  const tileY = (lat, z) => {
    const r = Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180;
    return Math.floor((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * Math.pow(2, z));
  };
  const setStatus = (message) => {
    const el = document.getElementById('offlineStatus');
    if (el) el.textContent = message;
  };
  const tileTemplates = async (style, cache) => {
    const templates = [];
    for (const source of Object.values(style.sources || {})) {
      if (Array.isArray(source.tiles)) templates.push(...source.tiles);
      else if (source.url) {
        try {
          const response = await fetch(source.url);
          if (response.ok) {
            await cache.put(source.url, response.clone());
            const json = await response.json();
            if (Array.isArray(json.tiles)) templates.push(...json.tiles);
          }
        } catch (_) {}
      }
    }
    return [...new Set(templates)];
  };
  const expandTemplate = (template, z, x, y) => template
    .replaceAll('{z}', z).replaceAll('{x}', x).replaceAll('{y}', y)
    .replaceAll('{ratio}', '').replaceAll('{s}', 'a');

  async function downloadVisibleArea(map) {
    if (!map || !map.isStyleLoaded()) {
      setStatus('El mapa todavía se está cargando.');
      return;
    }
    const bounds = map.getBounds();
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.floor(map.getZoom())));
    const style = map.getStyle();
    setStatus('Preparando la zona…');
    const cache = await caches.open(CACHE_NAME);
    const templates = await tileTemplates(style, cache);
    if (!templates.length) {
      setStatus('No se han podido localizar las fuentes del mapa.');
      return;
    }
    const tiles = new Set();
    for (let z = Math.max(MIN_ZOOM, zoom - 2); z <= Math.min(MAX_ZOOM, zoom + 2); z++) {
      const minX = tileX(bounds.getWest(), z);
      const maxX = tileX(bounds.getEast(), z);
      const minY = tileY(bounds.getNorth(), z);
      const maxY = tileY(bounds.getSouth(), z);
      for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
          for (const template of templates) {
            const url = expandTemplate(template, z, x, y);
            if (/^https?:\/\//.test(url)) tiles.add(url);
          }
        }
      }
    }
    if (tiles.size > MAX_TILES) {
      setStatus('Zona demasiado grande (' + tiles.size + ' teselas). Acércate más y vuelve a intentarlo.');
      return;
    }
    try {
      let saved = 0, failed = 0, done = 0;
      const list = [...tiles];
      for (let i = 0; i < list.length; i += 6) {
        const batch = list.slice(i, i + 6);
        await Promise.all(batch.map(async (url) => {
          try {
            if (!(await cache.match(url))) {
              const response = await fetch(url, { mode: 'cors' });
              if (!response.ok) throw new Error('HTTP ' + response.status);
              await cache.put(url, response.clone());
              saved++;
            }
          } catch (_) { failed++; }
          done++;
        }));
        setStatus('Guardando mapa… ' + done + ' / ' + list.length);
      }
      try {
        const styleResponse = await fetch(STYLE_URL);
        if (styleResponse.ok) await cache.put(STYLE_URL, styleResponse.clone());
      } catch (_) {}
      const meta = JSON.parse(localStorage.getItem('detectGpsOfflineAreas') || '[]');
      meta.push({ savedAt: new Date().toISOString(), center: map.getCenter().toArray(), zoom, tileCount: saved });
      localStorage.setItem('detectGpsOfflineAreas', JSON.stringify(meta.slice(-20)));
      setStatus('Zona guardada. ' + saved + ' teselas nuevas' + (failed ? ' · ' + failed + ' no disponibles' : '') + '.');
    } catch (error) {
      setStatus('No se pudo guardar. Comprueba el espacio disponible y vuelve a intentarlo.');
      console.warn('Descarga offline', error);
    }
  }

  async function clearOfflineMaps() {
    await caches.delete(CACHE_NAME);
    localStorage.removeItem('detectGpsOfflineAreas');
    setStatus('Mapas descargados eliminados del dispositivo.');
  }

  window.DetectOfflineMaps = {
    init(map) {
      document.getElementById('downloadOffline')?.addEventListener('click', () => downloadVisibleArea(map));
      document.getElementById('clearOffline')?.addEventListener('click', clearOfflineMaps);
      document.getElementById('offlineToggle')?.addEventListener('click', () => {
        document.getElementById('offlinePanel')?.classList.toggle('open');
      });
      if (!('caches' in window)) setStatus('Este navegador no permite guardar mapas sin conexión.');
      else {
        const areas = JSON.parse(localStorage.getItem('detectGpsOfflineAreas') || '[]');
        if (areas.length) setStatus(areas.length + ' descarga(s) guardada(s) en este dispositivo.');
      }
    }
  };
})();