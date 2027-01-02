import { PDFDocument } from 'pdf-lib'
import { resolveProjectPaths } from '#lib/11ty/index.js'
import path from 'node:path'

/**
 * Split a full publication PDF into individual per-section PDFs according to `pageMap`.
 *
 * Uses `PDFDocument.create()` + `copyPages()` rather than cloning the entire document
 * and calling `removePage()`, so each chapter PDF embeds only the images and fonts
 * referenced by its own pages (preventing 50x-100x full-book XObject bloat).
 *
 * @param  {Buffer|Uint8Array} file
 * @param  {Buffer|Uint8Array|undefined} coversFile
 * @param  {Object} pageMap
 * @param  {Object} pdfConfig
 * @return {Promise<Object<string, Uint8Array>>}
 */
export async function splitPdf(file, coversFile, pageMap, pdfConfig) {
  if (!pdfConfig || !pageMap || typeof pageMap !== 'object') {
    return {}
  }

  const { filename, outputDir } = pdfConfig
  const { output, projectRoot } = resolveProjectPaths()

  const pdfDoc = await PDFDocument.load(file)
  const totalPages = pdfDoc.getPageCount()
  const coversDoc = (coversFile !== undefined) ? await PDFDocument.load(coversFile) : undefined

  const resultFiles = {}

  for (const [pageId, pageConfig] of Object.entries(pageMap)) {
    const { endPage, startPage, coverPage } = pageConfig
    const safeStart = Math.max(0, Number(startPage))
    const safeEnd = Math.min(totalPages - 1, Number(endPage))
    if (!Number.isInteger(safeStart) || !Number.isInteger(safeEnd) || safeStart > safeEnd) {
      continue
    }

    const pageIndices = []
    for (let idx = safeStart; idx <= safeEnd; idx += 1) {
      pageIndices.push(idx)
    }

    const sectionDoc = await PDFDocument.create()

    if (coversDoc && coverPage !== undefined && coverPage >= 0 && coverPage < coversDoc.getPageCount()) {
      const [cover] = await sectionDoc.copyPages(coversDoc, [coverPage])
      sectionDoc.addPage(cover)
    }

    const copiedPages = await sectionDoc.copyPages(pdfDoc, pageIndices)
    for (const page of copiedPages) {
      sectionDoc.addPage(page)
    }

    const section = await sectionDoc.save()

    const sectionId = pageId.replace(/^page-/g, '')
    const sectionFn = `${filename}-${sectionId}.pdf`
    const sectionFp = path.join(projectRoot, output, outputDir || '', sectionFn)

    resultFiles[sectionFp] = section
  }

  return resultFiles
}