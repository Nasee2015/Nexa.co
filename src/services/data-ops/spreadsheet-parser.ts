export interface ParsedSpreadsheet {
  headers: string[]
  rows: Array<Record<string, string>>
  format: "CSV" | "XLSX"
}

export function parseCsvText(csvText: string): ParsedSpreadsheet {
  const clean = csvText.replace(/^\uFEFF/, "")
  const matrix: string[][] = []
  let row: string[] = []
  let cell = ""
  let inQuotes = false

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i]
    const next = clean[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"'
        i += 1
      } else if (ch === '"') {
        inQuotes = false
      } else {
        cell += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ",") {
      row.push(cell.trim())
      cell = ""
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && next === "\n") i += 1
      row.push(cell.trim())
      if (row.some((v) => v !== "")) {
        matrix.push(row)
      }
      row = []
      cell = ""
    } else {
      cell += ch
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell.trim())
    if (row.some((v) => v !== "")) {
      matrix.push(row)
    }
  }

  if (matrix.length === 0) {
    return { headers: [], rows: [], format: "CSV" }
  }

  const headers = matrix[0].map((h, idx) => h || `Column_${idx + 1}`)
  const rows = matrix.slice(1).map((vals) => {
    const record: Record<string, string> = {}
    headers.forEach((h, idx) => {
      record[h] = vals[idx] ?? ""
    })
    return record
  })

  return { headers, rows, format: "CSV" }
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
}

function encodeXmlEntities(val: string | number | null | undefined): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

async function inflateRawBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw")
  const writer = ds.writable.getWriter()
  await writer.write(new Uint8Array(bytes))
  await writer.close()
  const reader = ds.readable.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    total += value.length
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const ch of chunks) {
    out.set(ch, offset)
    offset += ch.length
  }
  return out
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8)
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  )
}

async function extractZipEntries(
  buffer: ArrayBuffer
): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer)
  const decoder = new TextDecoder("utf-8")
  const entries = new Map<string, string>()

  // Locate End of Central Directory (PK\x05\x06) to read exact sizes even with data descriptors
  let eocdOffset = -1
  for (let i = Math.max(0, bytes.length - 65557); i <= bytes.length - 22; i += 1) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      eocdOffset = i
    }
  }
  if (eocdOffset < 0) return entries

  const cdCount = readUint16LE(bytes, eocdOffset + 10)
  let ptr = readUint32LE(bytes, eocdOffset + 16)

  for (let n = 0; n < cdCount && ptr + 46 <= bytes.length; n += 1) {
    if (
      bytes[ptr] !== 0x50 ||
      bytes[ptr + 1] !== 0x4b ||
      bytes[ptr + 2] !== 0x01 ||
      bytes[ptr + 3] !== 0x02
    ) {
      break
    }
    const method = readUint16LE(bytes, ptr + 10)
    const compSize = readUint32LE(bytes, ptr + 20)
    const nameLen = readUint16LE(bytes, ptr + 28)
    const extraLen = readUint16LE(bytes, ptr + 30)
    const commentLen = readUint16LE(bytes, ptr + 32)
    const localHeaderOffset = readUint32LE(bytes, ptr + 42)
    const name = decoder.decode(bytes.slice(ptr + 46, ptr + 46 + nameLen))

    const lhNameLen = readUint16LE(bytes, localHeaderOffset + 26)
    const lhExtraLen = readUint16LE(bytes, localHeaderOffset + 28)
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen
    const slice = bytes.slice(dataStart, dataStart + compSize)

    if (name.endsWith(".xml") && compSize > 0) {
      const raw =
        method === 8 ? await inflateRawBytes(slice) : method === 0 ? slice : null
      if (raw) {
        entries.set(name, decoder.decode(raw))
      }
    }
    ptr += 46 + nameLen + extraLen + commentLen
  }

  return entries
}

function colRefToIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "").toUpperCase()
  let idx = 0
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64)
  }
  return Math.max(0, idx - 1)
}

function parseSharedStrings(xml: string | undefined): string[] {
  if (!xml) return []
  const items: string[] = []
  const siMatches = xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)
  for (const m of siMatches) {
    const tMatches = m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)
    let combined = ""
    for (const tm of tMatches) {
      combined += decodeXmlEntities(tm[1])
    }
    items.push(combined)
  }
  return items
}

function parseWorksheetXml(sheetXml: string, shared: string[]): string[][] {
  const matrix: string[][] = []
  const rowMatches = sheetXml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)
  for (const rm of rowMatches) {
    const rowCells: string[] = []
    const cellMatches = rm[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)
    let fallbackCol = 0
    for (const cm of cellMatches) {
      const attrs = cm[1]
      const inner = cm[2]
      const rMatch = attrs.match(/\br="([A-Z]+\d+)"/i)
      const tMatch = attrs.match(/\bt="([^"]+)"/i)
      const colIdx = rMatch ? colRefToIndex(rMatch[1]) : fallbackCol
      fallbackCol = colIdx + 1

      let val = ""
      const cType = tMatch ? tMatch[1] : ""
      if (cType === "inlineStr") {
        const tm = inner.match(/<t\b[^>]*>([\s\S]*?)<\/t>/)
        val = tm ? decodeXmlEntities(tm[1]) : ""
      } else {
        const vm = inner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/)
        if (vm) {
          val =
            cType === "s"
              ? (shared[Number(vm[1])] ?? "")
              : decodeXmlEntities(vm[1])
        }
      }
      rowCells[colIdx] = val.trim()
    }
    for (let i = 0; i < rowCells.length; i += 1) {
      if (rowCells[i] === undefined) rowCells[i] = ""
    }
    if (rowCells.some((v) => v !== "")) {
      matrix.push(rowCells)
    }
  }
  return matrix
}

export async function parseXlsxBuffer(
  buffer: ArrayBuffer
): Promise<ParsedSpreadsheet> {
  const textHead = new TextDecoder().decode(new Uint8Array(buffer).slice(0, 200))
  // Support SpreadsheetML XML workbooks seamlessly as well
  if (textHead.trimStart().startsWith("<")) {
    const fullXml = new TextDecoder().decode(new Uint8Array(buffer))
    const rowsMatrix: string[][] = []
    for (const rm of fullXml.matchAll(/<Row\b[^>]*>([\s\S]*?)<\/Row>/g)) {
      const cells: string[] = []
      for (const dm of rm[1].matchAll(/<Data\b[^>]*>([\s\S]*?)<\/Data>/g)) {
        cells.push(decodeXmlEntities(dm[1]).trim())
      }
      if (cells.some((c) => c !== "")) rowsMatrix.push(cells)
    }
    if (rowsMatrix.length === 0) return { headers: [], rows: [], format: "XLSX" }
    const headers = rowsMatrix[0]
    const rows = rowsMatrix.slice(1).map((vals) => {
      const rec: Record<string, string> = {}
      headers.forEach((h, i) => {
        rec[h] = vals[i] ?? ""
      })
      return rec
    })
    return { headers, rows, format: "XLSX" }
  }

  const entries = await extractZipEntries(buffer)
  const shared = parseSharedStrings(entries.get("xl/sharedStrings.xml"))
  const sheetXml =
    entries.get("xl/worksheets/sheet1.xml") ??
    Array.from(entries.entries()).find(([k]) =>
      k.startsWith("xl/worksheets/sheet")
    )?.[1]

  if (!sheetXml) {
    throw new Error("Unable to locate worksheet XML inside XLSX archive.")
  }

  const matrix = parseWorksheetXml(sheetXml, shared)
  if (matrix.length === 0) {
    return { headers: [], rows: [], format: "XLSX" }
  }

  const headers = matrix[0].map((h, i) => h || `Column_${i + 1}`)
  const rows = matrix.slice(1).map((vals) => {
    const rec: Record<string, string> = {}
    headers.forEach((h, idx) => {
      rec[h] = vals[idx] ?? ""
    })
    return rec
  })

  return { headers, rows, format: "XLSX" }
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i]
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function writeU16(view: DataView, off: number, val: number) {
  view.setUint16(off, val, true)
}

function writeU32(view: DataView, off: number, val: number) {
  view.setUint32(off, val, true)
}

function indexToColLetter(idx: number): string {
  let n = idx + 1
  let out = ""
  while (n > 0) {
    const rem = (n - 1) % 26
    out = String.fromCharCode(65 + rem) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

/**
 * Generates a real standard OOXML `.xlsx` ZIP package using uncompressed STORE entries.
 * Compatible with Excel, Google Sheets, LibreOffice, and `parseXlsxBuffer()`.
 */
export function buildSimpleXlsxBuffer(
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): Uint8Array {
  const enc = new TextEncoder()
  const allRows: Array<Array<string | number | null | undefined>> = [
    headers,
    ...rows,
  ]

  const rowsXml = allRows
    .map((r, rIdx) => {
      const cellsXml = r
        .map((val, cIdx) => {
          const ref = `${indexToColLetter(cIdx)}${rIdx + 1}`
          if (typeof val === "number" && Number.isFinite(val)) {
            return `<c r="${ref}"><v>${val}</v></c>`
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${encodeXmlEntities(val)}</t></is></c>`
        })
        .join("")
      return `<row r="${rIdx + 1}">${cellsXml}</row>`
    })
    .join("")

  const files: Array<{ name: string; data: Uint8Array }> = [
    {
      name: "[Content_Types].xml",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`
      ),
    },
    {
      name: "_rels/.rels",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
      ),
    },
    {
      name: "xl/workbook.xml",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${encodeXmlEntities(sheetName.slice(0, 31) || "Sheet1")}" sheetId="1" r:id="rId1"/></sheets></workbook>`
      ),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`
      ),
    },
    {
      name: "xl/worksheets/sheet1.xml",
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`
      ),
    },
  ]

  const localParts: Uint8Array[] = []
  const centralParts: Uint8Array[] = []
  let offset = 0

  for (const f of files) {
    const nameBytes = enc.encode(f.name)
    const sum = crc32(f.data)
    const lh = new Uint8Array(30 + nameBytes.length)
    const lhView = new DataView(lh.buffer)
    writeU32(lhView, 0, 0x04034b50)
    writeU16(lhView, 4, 20)
    writeU16(lhView, 8, 0)
    writeU32(lhView, 14, sum)
    writeU32(lhView, 18, f.data.length)
    writeU32(lhView, 22, f.data.length)
    writeU16(lhView, 26, nameBytes.length)
    lh.set(nameBytes, 30)

    localParts.push(lh, f.data)

    const cd = new Uint8Array(46 + nameBytes.length)
    const cdView = new DataView(cd.buffer)
    writeU32(cdView, 0, 0x02014b50)
    writeU16(cdView, 4, 20)
    writeU16(cdView, 6, 20)
    writeU32(cdView, 16, sum)
    writeU32(cdView, 20, f.data.length)
    writeU32(cdView, 24, f.data.length)
    writeU16(cdView, 28, nameBytes.length)
    writeU32(cdView, 42, offset)
    cd.set(nameBytes, 46)
    centralParts.push(cd)

    offset += lh.length + f.data.length
  }

  const cdSize = centralParts.reduce((s, p) => s + p.length, 0)
  const eocd = new Uint8Array(22)
  const eocdView = new DataView(eocd.buffer)
  writeU32(eocdView, 0, 0x06054b50)
  writeU16(eocdView, 8, files.length)
  writeU16(eocdView, 10, files.length)
  writeU32(eocdView, 12, cdSize)
  writeU32(eocdView, 16, offset)

  const totalLen = offset + cdSize + 22
  const out = new Uint8Array(totalLen)
  let pos = 0
  for (const p of localParts) {
    out.set(p, pos)
    pos += p.length
  }
  for (const c of centralParts) {
    out.set(c, pos)
    pos += c.length
  }
  out.set(eocd, pos)
  return out
}
