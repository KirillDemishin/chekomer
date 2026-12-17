/* ============================================================
   РЎРєР°РЅРµСЂ С‡РµРєРѕРІ вЂ” PWA (РѕС„Р»Р°Р№РЅ, С‡РёСЃС‚С‹Р№ JS)
   ============================================================ */

const STORES = ['РџСЏС‚С‘СЂРѕС‡РєР°', 'РњР°РіРЅРёС‚', 'РЇСЂС‡Рµ!', 'Р›РµРЅС‚Р°', 'РџРѕР±РµРґР°', 'РќРёР·РєРѕС†РµРЅ', 'РњРѕРЅРµС‚РєР°'];
const IGNORE_WORDS = ['РёС‚РѕРіРѕ', 'СЃСѓРјРјР°', 'РєР°СЂС‚Р°', 'СЃРґР°С‡Р°', 'РёРЅРЅ', 'С„РЅ', 'С„Рґ', 'С„Рї', 'РєР°СЃСЃРёСЂ', 'РЅР°РёРјРµРЅРѕРІР°РЅРёРµ', 'СЃС‚РѕРёРјРѕСЃС‚СЊ', 'РІРєР»СЋС‡Р°СЏ РЅР°Р»РѕРіРё', 'СЃСѓРјРјР° РЅРґСЃ'];

let appData = { receipts: [], dictionary: {} };
let currentScan = {
    imageFile: null,
    processedCanvas: null,
    rawText: '',
    products: [],
    total: 0,
    store: '',
    date: ''
};

function loadData() {
    try {
        const raw = localStorage.getItem('receiptScannerData');
        if (raw) appData = JSON.parse(raw);
    } catch (e) { console.error(e); }
    if (!appData.receipts) appData.receipts = [];
    if (!appData.dictionary) appData.dictionary = {};
}
function saveData() {
    localStorage.setItem('receiptScannerData', JSON.stringify(appData));
}

function init() {
    loadData();
    setupNavigation();
    setupScanner();
    setupPrices();
    setupBase();
    setupReviewModal();
    renderStoresList();
    renderPrices();
    renderDictionary();

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js').then((reg) => {
            reg.update().catch(() => {});
        }).catch(() => {});
        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (refreshing || !navigator.serviceWorker.controller) return;
            refreshing = true;
            window.location.reload();
        });
    }
}

/* ========== РќР°РІРёРіР°С†РёСЏ РїРѕ РІРєР»Р°РґРєР°Рј ========== */
function setupNavigation() {
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
            document.getElementById('tab-' + tab).classList.add('active');
            btn.classList.add('active');
            if (tab === 'prices') renderPrices();
            if (tab === 'base') renderDictionary();
        });
    });
}

function renderStoresList() {
    const datalist = document.getElementById('storeList');
    const select = document.getElementById('storeFilter');
    datalist.innerHTML = '';
    select.innerHTML = '<option value="">Р’СЃРµ РјР°РіР°Р·РёРЅС‹</option>';
    STORES.forEach(s => {
        const o1 = document.createElement('option'); o1.value = s; datalist.appendChild(o1);
        const o2 = document.createElement('option'); o2.value = s; select.appendChild(o2);
    });
    const storesFromReceipts = [...new Set(appData.receipts.map(r => r.store).filter(Boolean))];
    storesFromReceipts.forEach(s => {
        if (!STORES.includes(s)) {
            const o1 = document.createElement('option'); o1.value = s; datalist.appendChild(o1);
            const o2 = document.createElement('option'); o2.value = s; select.appendChild(o2);
        }
    });
}

/* ========== РЎРєР°РЅРµСЂ ========== */
function setupScanner() {
    document.getElementById('btnCamera').addEventListener('click', openCamera);
    document.getElementById('btnGallery').addEventListener('click', () => {
        document.getElementById('fileInput').click();
    });
    document.getElementById('fileInput').addEventListener('change', (e) => {
        if (e.target.files[0]) loadImageFile(e.target.files[0]);
    });
    document.getElementById('btnManual').addEventListener('click', openManualEntry);
    document.getElementById('btnReview').addEventListener('click', openReviewModal);
}

let cameraStream = null;
let cameraVideo = null;

function openCamera() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-height:92vh;">
            <div class="modal-header"><h2>РљР°РјРµСЂР°</h2><button class="btn-close" id="btnCloseCam">вњ•</button></div>
            <div style="padding:16px 20px; display:flex; flex-direction:column; gap:12px; align-items:center;">
                <video id="camVideo" autoplay playsinline style="width:100%; max-width:400px; background:#000; border-radius:10px; border:1px solid var(--border);"></video>
                <div style="display:flex; gap:8px;">
                    <button id="btnCapture" class="btn btn-primary">РЎРґРµР»Р°С‚СЊ С„РѕС‚Рѕ</button>
                    <button id="btnUseGallery" class="btn btn-outline">РР· РіР°Р»РµСЂРµРё</button>
                </div>
            </div>
        </div>`;
    document.body.appendChild(modal);
    modal.classList.remove('hidden');

    document.getElementById('btnCloseCam').onclick = () => { stopCamera(); modal.remove(); };
    document.getElementById('btnUseGallery').onclick = () => { stopCamera(); modal.remove(); document.getElementById('fileInput').click(); };
    document.getElementById('btnCapture').onclick = () => {
        const video = document.getElementById('camVideo');
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        stopCamera();
        modal.remove();
        processImageElement(canvas);
    };

    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        .then(stream => {
            cameraStream = stream;
            document.getElementById('camVideo').srcObject = stream;
            cameraVideo = document.getElementById('camVideo');
        })
        .catch(err => { alert('РљР°РјРµСЂР° РЅРµРґРѕСЃС‚СѓРїРЅР°: ' + err.message); stopCamera(); modal.remove(); });
}

function stopCamera() {
    if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; }
    if (cameraVideo) cameraVideo.srcObject = null;
}

function loadImageFile(file) {
    const img = new Image();
    img.onload = () => processImageElement(img);
    img.src = URL.createObjectURL(file);
}

function processImageElement(imgEl) {
    const canvas = preprocessImage(imgEl);
    showPreview(canvas);
    runOCR(canvas);
}

function preprocessImage(imgEl) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const maxDim = 1200;
    let w = imgEl.width, h = imgEl.height;
    if (w > maxDim || h > maxDim) {
        const scale = maxDim / Math.max(w, h);
        w = Math.round(w * scale);
        h = Math.round(h * scale);
    }
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(imgEl, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
        const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        let adj = (gray - 128) * 1.6 + 128;
        adj = Math.min(255, Math.max(0, adj));
        data[i] = adj; data[i + 1] = adj; data[i + 2] = adj;
    }
    ctx.putImageData(imageData, 0, 0);
    currentScan.processedCanvas = canvas;
    return canvas;
}

function showPreview(canvas) {
    const container = document.getElementById('previewContainer');
    const preview = document.getElementById('previewCanvas');
    preview.width = canvas.width;
    preview.height = canvas.height;
    preview.getContext('2d').drawImage(canvas, 0, 0);
    container.classList.remove('hidden');
}
async function runOCR(imageEl) {
    const progress = document.getElementById('ocrProgress');
    const fill = document.getElementById('ocrProgressFill');
    const textEl = document.getElementById('ocrProgressText');
    progress.classList.remove('hidden');
    const worker = await Tesseract.createWorker('rus', 1, {
        logger: (m) => {
            if (m.status === 'recognizing text') {
                const pct = Math.round(m.progress * 100);
                fill.style.width = pct + '%';
                textEl.textContent = pct + '%';
            }
        }
    });
    try {
        const { data: { text } } = await worker.recognize(imageEl);
        await worker.terminate();
        currentScan.rawText = text || '';
        document.getElementById('ocrText').value = currentScan.rawText;
        detectStore(currentScan.rawText);
        progress.classList.add('hidden');
        document.getElementById('ocrResult').classList.remove('hidden');
    } catch (err) {
        progress.classList.add('hidden');
        alert('РћС€РёР±РєР° СЂР°СЃРїРѕР·РЅР°РІР°РЅРёСЏ: ' + err.message);
    }
}

function detectStore(text) {
    const lower = text.toLowerCase();
    let found = '';
    // Special detection for РњРѕРЅРµС‚РєР° / Р­Р»РµРјРµРЅС‚-РўСЂРµР№Рґ
    if (lower.includes('РјРѕРЅРµС‚РєР°') || lower.includes('СЌР»РµРјРµРЅС‚-С‚СЂРµР№Рґ') || lower.includes('СЌР»РµРјРµРЅС‚ С‚СЂРµР№Рґ')) {
        found = 'РњРѕРЅРµС‚РєР°';
    } else {
        for (const s of STORES) { if (lower.includes(s.toLowerCase())) { found = s; break; } }
    }
    const el = document.getElementById('storeDetect');
    el.textContent = found ? 'РћР±РЅР°СЂСѓР¶РµРЅ РјР°РіР°Р·РёРЅ: ' + found : 'РњР°РіР°Р·РёРЅ РЅРµ СЂР°СЃРїРѕР·РЅР°РЅ';
    el.classList.remove('hidden');
    currentScan.store = found;
}

function openManualEntry() {
    currentScan = { imageFile: null, processedCanvas: null, rawText: '', products: [], total: 0, store: '', date: '' };
    document.getElementById('previewContainer').classList.add('hidden');
    document.getElementById('ocrResult').classList.add('hidden');
    document.getElementById('ocrText').value = '';
    openReviewModal();
}

/* ========== РџР°СЂСЃРµСЂ С‡РµРєР° ========== */
function parseReceiptText(text) {
    const lines = text.split('\n');
    const products = [];
    let total = 0;
    let store = detectStoreFromText(text);
    let parsedDate = '';

    // Extract date DD.MM.YYYY -> YYYY-MM-DD
    const dateMatch = text.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (dateMatch) {
        const d = dateMatch[1].padStart(2, '0');
        const m = dateMatch[2].padStart(2, '0');
        const y = dateMatch[3];
        parsedDate = `${y}-${m}-${d}`;
    }

    let prevName = '';

    for (let i = 0; i < lines.length; i++) {
        let rawLine = lines[i];
        let line = rawLine.trim();
        if (!line) continue;
        const lower = line.toLowerCase();

        if (lower.match(/^\[[Рјm]\+\]/)) continue;

        if (lower.includes('РЅР°РёРјРµРЅРѕРІР°РЅРёРµ') || lower.includes('СЃС‚РѕРёРјРѕСЃС‚СЊ') ||
            lower.includes('РІРєР»СЋС‡Р°СЏ РЅР°Р»РѕРіРё') || lower.includes('СЃСѓРјРјР° РЅРґСЃ')) {
            continue;
        }

        if (IGNORE_WORDS.some(w => lower.includes(w))) {
            if ((lower.includes('РёС‚РѕРіРѕ') || lower.includes('СЃСѓРјРјР°'))) {
                const m = line.match(/(\d+[.,]\d{2})\s*$/);
                if (m) total = parseFloat(m[1].replace(',', '.'));
            }
            continue;
        }

        const ndsIdx = line.search(/РЅРґСЃ10%|РЅРґСЃ22%|РґСЃ10%|РґСЃ22%/i);
        const qtyMatch = line.match(/(\d+(?:[.,]\d+)?)\s*(РєРі|Рі|РјР»|Р»|С€С‚)\.?\s*x/i);

        if (ndsIdx >= 0 && qtyMatch) {
            const weightStr = qtyMatch[1];
            const unitStr = qtyMatch[2].toLowerCase();
            const weight = parseFloat(weightStr.replace(',', '.'));

            const allPrices = line.match(/\d+[.,]\d{2}/g);
            let price = null;
            if (allPrices && allPrices.length >= 1) {
                price = parseFloat(allPrices[allPrices.length - 1].replace(',', '.'));
            }

            let namePart = line.substring(0, ndsIdx).trim();
            namePart = namePart.replace(/[^a-zA-ZР°-СЏС‘0-9\s\-\.]+/g, ' ').replace(/\s+/g, ' ').trim();

            let name = '';
            if (namePart.length < 3 || !namePart) {
                name = (prevName && prevName.length >= 2) ? prevName : '';
            } else {
                name = namePart;
            }

            let unit = 'С€С‚';
            if (unitStr === 'РєРі') unit = 'РєРі';
            else if (unitStr === 'Рі') unit = 'Рі';
            else if (unitStr === 'РјР»') unit = 'РјР»';
            else if (unitStr === 'Р»') unit = 'Р»';
            else if (unitStr === 'С€С‚') unit = 'С€С‚';

            if (unit === 'С€С‚' && weight == null) {
                const nameWeightMatch = name.match(/(\d+(?:[.,]\d+)?)\s*(РєРі|Рі|РјР»|Р»)\b/i);
                if (nameWeightMatch) {
                    weight = parseFloat(nameWeightMatch[1].replace(',', '.'));
                    unit = nameWeightMatch[2].toLowerCase();
                }
            }

            if (!name || name.length < 2) continue;

            products.push({
                id: Date.now() + Math.random() + i,
                name: name,
                weight: weight,
                unit: unit,
                price: price || 0
            });

            prevName = name;
            continue;
        }

        prevName = line.replace(/[^a-zA-ZР°-СЏС‘0-9\s\-\.]+/g, ' ').replace(/\s+/g, ' ').trim();
    }

    return { products, total, store, date: parsedDate };
}
function detectStoreFromText(text) {
    const lower = text.toLowerCase();
    for (const s of STORES) if (lower.includes(s.toLowerCase())) return s;
    return '';
}

function normalizeKey(name) {
    return name.toLowerCase().replace(/[^\w\s]/g, '').replace(/\s+/g, ' ').trim();
}

/* ========== РњРѕРґР°Р»СЊРЅРѕРµ РѕРєРЅРѕ РїСЂРѕРІРµСЂРєРё ========== */
function setupReviewModal() {
    document.getElementById('btnCloseReview').addEventListener('click', closeReviewModal);
    document.getElementById('btnCancelReview').addEventListener('click', closeReviewModal);
    document.getElementById('btnSaveReceipt').addEventListener('click', saveReceiptFromReview);
    document.getElementById('btnAddItem').addEventListener('click', addEmptyReviewItem);
    document.getElementById('reviewDate').value = new Date().toISOString().split('T')[0];

    document.getElementById('reviewStore').addEventListener('input', (e) => {
        currentScan.store = e.target.value.trim();
    });
    document.getElementById('reviewDate').addEventListener('change', (e) => {
        currentScan.date = e.target.value;
    });
}

function openReviewModal() {
    const modal = document.getElementById('reviewModal');
    if (currentScan.rawText && !currentScan.products.length) {
        const parsed = parseReceiptText(currentScan.rawText);
        currentScan.products = parsed.products;
        if (!currentScan.total) currentScan.total = parsed.total;
        if (!currentScan.store) currentScan.store = parsed.store || '';
        if (parsed.date) currentScan.date = parsed.date;
    }

    document.getElementById('reviewStore').value = currentScan.store || '';
    document.getElementById('reviewDate').value = currentScan.date || new Date().toISOString().split('T')[0];

    renderReviewItems();
    updateReviewTotal();
    modal.classList.remove('hidden');
}

function closeReviewModal() {
    document.getElementById('reviewModal').classList.add('hidden');
}

function renderReviewItems() {
    const container = document.getElementById('reviewItemsContainer');
    container.innerHTML = '';
    currentScan.products.forEach((p, idx) => {
        const div = document.createElement('div');
        div.className = 'review-item';
        div.innerHTML = `
            <div class="r-name-row">
                <input type="text" data-idx="${idx}" class="r-name" value="${escapeHtml(p.name)}" placeholder="РќР°Р·РІР°РЅРёРµ С‚РѕРІР°СЂР°">
            </div>
            <div class="r-fields-row">
                <input type="number" data-idx="${idx}" class="r-weight" value="${p.weight || ''}" placeholder="Р’РµСЃ/РћР±СЉС‘Рј">
                <select data-idx="${idx}" class="r-unit">
                    <option value="С€С‚" ${p.unit === 'С€С‚' ? 'selected' : ''}>С€С‚</option>
                    <option value="Рі" ${p.unit === 'Рі' ? 'selected' : ''}>Рі</option>
                    <option value="РєРі" ${p.unit === 'РєРі' ? 'selected' : ''}>РєРі</option>
                    <option value="РјР»" ${p.unit === 'РјР»' ? 'selected' : ''}>РјР»</option>
                    <option value="Р»" ${p.unit === 'Р»' ? 'selected' : ''}>Р»</option>
                </select>
                <input type="number" data-idx="${idx}" class="r-price" value="${p.price || ''}" step="0.01" placeholder="Р¦РµРЅР°">
                <span class="r-total">${formatMoney(p.price || 0)}</span>
                <button class="btn-delete-item" data-idx="${idx}">вњ•</button>
            </div>
        `;
        container.appendChild(div);

        div.querySelectorAll('.r-name, .r-weight, .r-unit, .r-price').forEach(inp => {
            inp.addEventListener('change', (e) => updateReviewItem(idx, inp.classList.contains('r-name') ? 'name' :
                inp.classList.contains('r-weight') ? 'weight' : inp.classList.contains('r-unit') ? 'unit' : 'price', e.target.value));
        });
        div.querySelector('.btn-delete-item').addEventListener('click', () => {
            currentScan.products.splice(idx, 1);
            renderReviewItems();
            updateReviewTotal();
        });
    });
}

function updateReviewItem(idx, field, val) {
    if (field === 'name') currentScan.products[idx].name = val.trim();
    else if (field === 'weight') currentScan.products[idx].weight = val ? parseFloat(val) : null;
    else if (field === 'unit') currentScan.products[idx].unit = val;
    else if (field === 'price') currentScan.products[idx].price = val ? parseFloat(val) : 0;
    updateReviewTotal();
}

function addEmptyReviewItem() {
    currentScan.products.push({ id: Date.now() + Math.random(), name: '', weight: null, unit: 'С€С‚', price: 0 });
    renderReviewItems();
}

function updateReviewTotal() {
    const total = currentScan.products.reduce((s, p) => s + (p.price || 0), 0);
    document.getElementById('reviewTotal').textContent = formatMoney(total);
    currentScan.total = total;
}

function formatMoney(v) {
    return (v || 0).toFixed(2).replace('.', ',');
}

function escapeHtml(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function saveReceiptFromReview() {
    const storeInput = document.getElementById('reviewStore').value.trim();
    const dateInput = document.getElementById('reviewDate').value;
    if (!storeInput) { alert('РЈРєР°Р¶РёС‚Рµ РјР°РіР°Р·РёРЅ'); return; }
    if (!currentScan.products.length) { alert('Р”РѕР±Р°РІСЊС‚Рµ С…РѕС‚СЏ Р±С‹ РѕРґРёРЅ С‚РѕРІР°СЂ'); return; }

    currentScan.store = storeInput;
    currentScan.date = dateInput;

    const receipt = {
        id: Date.now(),
        store: currentScan.store,
        date: currentScan.date,
        total: currentScan.total,
        products: currentScan.products.map(p => ({ ...p }))
    };

    appData.receipts.push(receipt);
    saveData();
    closeReviewModal();
    renderStoresList();
    renderPrices();

    currentScan = { imageFile: null, processedCanvas: null, rawText: '', products: [], total: 0, store: '', date: '' };
    document.getElementById('previewContainer').classList.add('hidden');
    document.getElementById('ocrResult').classList.add('hidden');
    document.getElementById('ocrText').value = '';
    alert('Р§РµРє СЃРѕС…СЂР°РЅС‘РЅ');
}

/* ========== Р’РєР»Р°РґРєР°: Р¦РµРЅС‹ ========== */
function setupPrices() {
    document.getElementById('priceSearch').addEventListener('input', renderPrices);
    document.getElementById('storeFilter').addEventListener('change', renderPrices);
    document.getElementById('sortSelect').addEventListener('change', renderPrices);
}

function calcPricePerKg(p) {
    if (!p.weight || p.weight <= 0) return null;
    const w = p.unit === 'Рі' ? p.weight / 1000 : p.unit === 'РєРі' ? p.weight :
        p.unit === 'РјР»' ? p.weight / 1000 : p.unit === 'Р»' ? p.weight : null;
    if (!w) return null;
    return p.price / w;
}

function renderPrices() {
    const search = document.getElementById('priceSearch').value.toLowerCase();
    const storeFilter = document.getElementById('storeFilter').value;
    const sort = document.getElementById('sortSelect').value;

    let rows = [];
    appData.receipts.forEach(r => {
        r.products.forEach(p => {
            if (p.name.toLowerCase().includes(search) && (!storeFilter || r.store === storeFilter)) {
                rows.push({ receipt: r, product: p });
            }
        });
    });

    if (sort === 'name') rows.sort((a, b) => a.product.name.localeCompare(b.product.name));
    else if (sort === 'price') {
        const pa = calcPricePerKg(a.product) || 0;
        const pb = calcPricePerKg(b.product) || 0;
        rows.sort((a, b) => pa - pb);
    } else if (sort === 'date') rows.sort((a, b) => (b.receipt.date || '').localeCompare(a.receipt.date || ''));

    const tbody = document.getElementById('pricesTableBody');
    tbody.innerHTML = '';
    const empty = document.getElementById('emptyPrices');
    if (rows.length === 0) { empty.classList.remove('hidden'); } else { empty.classList.add('hidden'); }

    const productGroups = {};
    rows.forEach(row => {
        if (!productGroups[row.product.name]) productGroups[row.product.name] = [];
        productGroups[row.product.name].push(row);
    });

    Object.entries(productGroups).forEach(([pname, items]) => {
        const perUnits = items.map(i => calcPricePerKg(i.product)).filter(Boolean);
        const best = perUnits.length ? Math.min(...perUnits) : null;
        items.forEach((item, i) => {
            const tr = document.createElement('tr');
            const pu = calcPricePerKg(item.product);
            const isBest = best !== null && pu !== null && Math.abs(pu - best) < 0.0001;
            tr.innerHTML = `
                <td>${i === 0 ? `<strong>${escapeHtml(pname)}</strong>` : ''}</td>
                <td>${escapeHtml(item.receipt.store)}</td>
                <td class="price-cell">${formatMoney(item.product.price)}</td>
                <td class="price-per-unit ${isBest ? 'best-price' : ''}">${pu ? pu.toFixed(2).replace('.', ',') : 'вЂ”'}</td>
                <td>${item.receipt.date}</td>
                <td><button class="btn-delete-item" data-receipt="${item.receipt.id}" data-product="${item.product.id}">вњ•</button></td>
            `;
            tbody.appendChild(tr);
        });
    });

    document.querySelectorAll('#pricesTableBody .btn-delete-item').forEach(btn => {
        btn.addEventListener('click', () => {
            const rid = btn.dataset.receipt;
            const pid = btn.dataset.product;
            const receipt = appData.receipts.find(r => r.id == rid);
            if (receipt) {
                receipt.products = receipt.products.filter(p => p.id != pid);
                if (receipt.products.length === 0) appData.receipts = appData.receipts.filter(r => r.id != rid);
                saveData();
                renderPrices();
            }
        });
    });
}

/* ========== Р’РєР»Р°РґРєР°: Р‘Р°Р·Р° ========== */
function setupBase() {
    document.getElementById('btnExportCSV').addEventListener('click', exportCSV);
    document.getElementById('btnExportJSON').addEventListener('click', exportJSON);
    document.getElementById('btnImportJSON').addEventListener('click', () => {
        document.getElementById('importFileInput').click();
    });
    document.getElementById('importFileInput').addEventListener('change', (e) => {
        if (e.target.files[0]) importJSON(e.target.files[0]);
    });
}

function renderDictionary() {
    const tbody = document.getElementById('dictionaryTableBody');
    const empty = document.getElementById('emptyDictionary');
    const entries = Object.entries(appData.dictionary);
    tbody.innerHTML = '';
    if (entries.length === 0) { empty.classList.remove('hidden'); } else { empty.classList.add('hidden'); }
    entries.forEach(([key, val]) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td>${escapeHtml(key)}</td><td>${escapeHtml(val)}</td>
            <td><button class="btn-delete-item" data-key="${escapeHtml(key)}">вњ•</button></td>`;
        tbody.appendChild(tr);
    });
    document.querySelectorAll('#dictionaryTableBody .btn-delete-item').forEach(btn => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.key;
            delete appData.dictionary[key];
            saveData();
            renderDictionary();
        });
    });
}

/* ========== Р­РєСЃРїРѕСЂС‚ / РРјРїРѕСЂС‚ ========== */
function exportCSV() {
    const BOM = '\uFEFF';
    const headers = ['РўРѕРІР°СЂ', 'Р’РµСЃ', 'Р•РґРёРЅРёС†Р°', 'Р¦РµРЅР°', 'РњР°РіР°Р·РёРЅ', 'Р”Р°С‚Р°'];
    const rows = appData.receipts.flatMap(r =>
        r.products.map(p => [
            p.name,
            p.weight || '',
            p.unit || 'С€С‚',
            p.price,
            r.store,
            r.date
        ].join(';'))
    );
    const csv = BOM + headers.join(';') + '\n' + rows.join('\n');
    downloadFile(csv, 'receipts.csv', 'text/csv;charset=utf-8');
}

function exportJSON() {
    const data = { receipts: appData.receipts, dictionary: appData.dictionary, exportedAt: new Date().toISOString() };
    downloadFile(JSON.stringify(data, null, 2), 'receipts-backup.json', 'application/json');
}

function importJSON(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            const data = JSON.parse(e.target.result);
            if (!confirm('РРјРїРѕСЂС‚РёСЂРѕРІР°С‚СЊ РґР°РЅРЅС‹Рµ? Р­С‚Рѕ Р·Р°РјРµРЅРёС‚ С‚РµРєСѓС‰СѓСЋ Р±Р°Р·Сѓ Рё СЃР»РѕРІР°СЂСЊ.')) return;
            appData.receipts = data.receipts || [];
            appData.dictionary = data.dictionary || {};
            saveData();
            renderStoresList();
            renderPrices();
            renderDictionary();
            alert('РРјРїРѕСЂС‚ Р·Р°РІРµСЂС€С‘РЅ');
        } catch (err) { alert('РћС€РёР±РєР° РёРјРїРѕСЂС‚Р°: ' + err.message); }
    };
    reader.readAsText(file);
}

function downloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/* ========== Р—Р°РїСѓСЃРє ========== */
init();