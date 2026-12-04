const encoder = new TextEncoder();
const BATCH_BYTES = 2_000_000;
const SINGLE_REQUEST_BYTES = 7_500_000;
const WRAPPER_BYTES = encoder.encode('{"lisanslar":[]}').length;

// The request size is bounded; the complete backup has no record-count cap.
// Parent agencies arrive first so child records retain their seat authority.
export function licenseImportBatches(licenses) {
    if (!Array.isArray(licenses) || !licenses.length || licenses.some(row => !row || typeof row.kod !== 'string' || !row.kod || row.kod.length > 160)) {
        throw new Error('Geçerli bir lisans yedeği seçin.');
    }
    const ordered = [...licenses.filter(row => row.tip === 'ajans'), ...licenses.filter(row => row.tip !== 'ajans')];
    const batches = [];
    let batch = [], bytes = WRAPPER_BYTES;
    for (const row of ordered) {
        const size = encoder.encode(JSON.stringify(row)).length;
        if (size + WRAPPER_BYTES > SINGLE_REQUEST_BYTES) throw new Error('Tek bir lisans kaydı istek boyutunu aşıyor. Yedek işlenmedi.');
        if (batch.length && (batch.length >= 500 || bytes + size + 1 > BATCH_BYTES)) {
            batches.push(batch); batch = []; bytes = WRAPPER_BYTES;
        }
        batch.push(row); bytes += size + 1;
    }
    if (batch.length) batches.push(batch);
    return batches;
}

export async function importLicenseBackup(licenses, send, progress = () => {}) {
    const batches = licenseImportBatches(licenses);
    let processed = 0, added = 0, total = 0;
    for (const batch of batches) {
        try {
            const result = await send({lisanslar:batch});
            added += result.eklenen; total = result.toplam;
            processed += batch.length;
            progress(processed, licenses.length);
        } catch (error) {
            throw new Error(`${error.message} ${processed}/${licenses.length} kayıt işlendi. Aynı yedeği tekrar yüklemek mevcut lisansları çoğaltmaz.`);
        }
    }
    return {eklenen:added, toplam:total};
}
