/* 엑셀(xlsx)·CSV·HTML 표 파일을 읽어 행 목록으로 바꿉니다 (외부 라이브러리 없이, 기기 안에서만) */
(function (g) {
  'use strict';
  const MJ = g.MJ;

  class SheetError extends Error {}

  // ---------- ZIP(xlsx) ----------
  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new SheetError('이 브라우저에서는 엑셀 파일을 열 수 없어요. CSV로 저장해서 올려 주세요.');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  function openZip(buf) {
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new SheetError('엑셀 파일을 읽지 못했어요. 파일이 손상되지 않았는지 확인해 주세요.');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const files = new Map();
    const utf8 = new TextDecoder();
    for (let n = 0; n < count && dv.getUint32(p, true) === 0x02014b50; n++) {
      const nameLen = dv.getUint16(p + 28, true);
      files.set(utf8.decode(buf.subarray(p + 46, p + 46 + nameLen)), {
        method: dv.getUint16(p + 10, true),
        size: dv.getUint32(p + 20, true),
        local: dv.getUint32(p + 42, true),
      });
      p += 46 + nameLen + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    }
    return async name => {
      const f = files.get(name);
      if (!f) return null;
      const start = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
      const data = buf.subarray(start, start + f.size);
      if (f.method === 0) return utf8.decode(data);
      if (f.method === 8) return utf8.decode(await inflateRaw(data));
      throw new SheetError('지원하지 않는 엑셀 압축 방식이에요. CSV로 저장해서 올려 주세요.');
    };
  }

  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const tags = (node, name) => Array.from(node.getElementsByTagNameNS('*', name));
  const colIndex = ref => { let n = 0; for (const ch of ref.replace(/[^A-Z]/gi, '').toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

  async function readXlsx(buf) {
    const get = openZip(buf);
    const shared = [];
    const ss = await get('xl/sharedStrings.xml');
    if (ss) {
      for (const si of tags(xml(ss), 'si')) {
        shared.push(tags(si, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join(''));
      }
    }

    let path = 'xl/worksheets/sheet1.xml';
    try {
      const first = tags(xml(await get('xl/workbook.xml')), 'sheet')[0];
      const rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
      for (const rel of tags(xml(await get('xl/_rels/workbook.xml.rels')), 'Relationship')) {
        if (rel.getAttribute('Id') !== rid) continue;
        const target = rel.getAttribute('Target');
        path = target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '');
      }
    } catch (err) { /* 기본 경로로 읽습니다 */ }

    const sheetXml = (await get(path)) || (await get('xl/worksheets/sheet1.xml'));
    if (!sheetXml) throw new SheetError('엑셀에서 시트를 찾지 못했어요.');
    const rows = [];
    for (const row of tags(xml(sheetXml), 'row')) {
      const cells = [];
      for (const c of tags(row, 'c')) {
        const ref = c.getAttribute('r');
        const col = ref ? colIndex(ref) : cells.length;
        const type = c.getAttribute('t');
        const v = tags(c, 'v')[0];
        let val = v ? v.textContent : '';
        if (type === 's') val = shared[+val] ?? '';
        else if (type === 'inlineStr') val = tags(c, 't').map(t => t.textContent).join('');
        cells[col] = val;
      }
      const r = parseInt(row.getAttribute('r'), 10);
      rows[isNaN(r) ? rows.length : r - 1] = Array.from(cells, x => x ?? '');
    }
    return Array.from(rows, x => x || []);
  }

  // ---------- 글자 파일(CSV·HTML) ----------
  function decodeText(bytes) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '');
    } catch (err) {
      return new TextDecoder('euc-kr').decode(bytes);
    }
  }

  function readCsv(text) {
    const head = text.slice(0, 3000);
    const delim = (head.match(/\t/g) || []).length > (head.match(/,/g) || []).length ? '\t' : ',';
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch !== '"') cell += ch;
        else if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else if (ch === '"') quoted = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch !== '\r') cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  function readHtml(text) {
    const doc = new DOMParser().parseFromString(text, 'text/html');
    return Array.from(doc.querySelectorAll('tr')).map(tr =>
      Array.from(tr.querySelectorAll('th,td')).map(td => td.textContent.replace(/\s+/g, ' ').trim()));
  }

  /** 파일을 읽어 { kind, rows } 를 돌려줍니다 */
  async function read(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (buf[0] === 0x50 && buf[1] === 0x4b) return { kind: 'xlsx', rows: await readXlsx(buf) };
    if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) {
      throw new SheetError('예전 엑셀(.xls) 형식이에요. 엑셀에서 \'다른 이름으로 저장\' → \'Excel 통합 문서(.xlsx)\'나 CSV로 바꿔서 올려 주세요.');
    }
    const text = decodeText(buf);
    if (/^\s*</.test(text) && /<t[rd][\s>]/i.test(text)) return { kind: 'html', rows: readHtml(text) };
    return { kind: 'csv', rows: readCsv(text) };
  }

  MJ.sheet = { read, readCsv, readHtml, SheetError };
})(window);
