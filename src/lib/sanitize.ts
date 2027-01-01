import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'p', 'div', 'br', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del',
  'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'a', 'img', 'hr',
  'sub', 'sup', 'font',
];

const ALLOWED_ATTR = [
  'href', 'target', 'rel', 'src', 'alt', 'width', 'height', 'style',
  'colspan', 'rowspan', 'align', 'color', 'face', 'size', 'class',
];

export function isSafeUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('mailto:')) {
    return true;
  }
  return false;
}

export function isSafeImageSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return true;
  return false;
}

export function sanitizeHtml(dirty: string): string {
  const clean = DOMPurify.sanitize(dirty || '', {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|data:image\/(?:png|jpeg|jpg|webp|gif);base64,)/i,
  });

  // Extra pass on anchor tags to enforce rel="noopener noreferrer" and safe href
  if (typeof document === 'undefined') return clean;
  const template = document.createElement('template');
  template.innerHTML = clean;
  template.content.querySelectorAll('a').forEach((a) => {
    const href = a.getAttribute('href') || '';
    if (!isSafeUrl(href)) {
      a.removeAttribute('href');
    } else {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }
  });
  template.content.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (!isSafeImageSrc(src)) {
      img.remove();
    } else {
      img.setAttribute('referrerpolicy', 'no-referrer');
    }
  });
  return template.innerHTML;
}

/**
 * Converts simple Markdown (headings, bold, italic, bullets, numbered lists,
 * and pipe tables) produced by document analysis into clean sanitized HTML
 * ready to insert onto a notebook page.
 */
export function markdownToSafeHtml(md: string): string {
  const lines = (md || '').replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let inUl = false;
  let inOl = false;
  let tableBuffer: string[] = [];

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const inline = (s: string) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__(.+?)__/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<span style="font-family:monospace;background:#f1f5f9;padding:0 3px;border-radius:2px;">$1</span>');

  const closeLists = () => {
    if (inUl) {
      html.push('</ul>');
      inUl = false;
    }
    if (inOl) {
      html.push('</ol>');
      inOl = false;
    }
  };

  const flushTable = () => {
    if (tableBuffer.length === 0) return;
    const rows = tableBuffer
      .map((r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
      .filter((r) => r.some((c) => c.length > 0));

    // Skip separator row like | --- | --- |
    const dataRows = rows.filter((r) => !r.every((c) => /^:?-+:?$/.test(c)));
    if (dataRows.length > 0) {
      html.push('<table><thead><tr>');
      dataRows[0].forEach((cell) => html.push(`<th>${inline(cell)}</th>`));
      html.push('</tr></thead><tbody>');
      dataRows.slice(1).forEach((row) => {
        html.push('<tr>');
        row.forEach((cell) => html.push(`<td>${inline(cell)}</td>`));
        html.push('</tr>');
      });
      html.push('</tbody></table>');
    }
    tableBuffer = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (/^\|.*\|$/.test(line)) {
      closeLists();
      tableBuffer.push(line);
      continue;
    } else if (tableBuffer.length > 0) {
      flushTable();
    }

    if (!line) {
      closeLists();
      html.push('<p><br></p>');
      continue;
    }
    if (/^---+$/.test(line)) {
      closeLists();
      html.push('<hr>');
      continue;
    }
    const h3 = line.match(/^###\s+(.+)/);
    if (h3) {
      closeLists();
      html.push(`<h3>${inline(h3[1])}</h3>`);
      continue;
    }
    const h2 = line.match(/^##\s+(.+)/);
    if (h2) {
      closeLists();
      html.push(`<h2>${inline(h2[1])}</h2>`);
      continue;
    }
    const h1 = line.match(/^#\s+(.+)/);
    if (h1) {
      closeLists();
      html.push(`<h1>${inline(h1[1])}</h1>`);
      continue;
    }
    const ul = line.match(/^[-*•]\s+(.+)/);
    if (ul) {
      if (inOl) {
        html.push('</ol>');
        inOl = false;
      }
      if (!inUl) {
        html.push('<ul>');
        inUl = true;
      }
      html.push(`<li>${inline(ul[1])}</li>`);
      continue;
    }
    const ol = line.match(/^\d+\.\s+(.+)/);
    if (ol) {
      if (inUl) {
        html.push('</ul>');
        inUl = false;
      }
      if (!inOl) {
        html.push('<ol>');
        inOl = true;
      }
      html.push(`<li>${inline(ol[1])}</li>`);
      continue;
    }
    closeLists();
    html.push(`<p>${inline(line)}</p>`);
  }

  closeLists();
  flushTable();
  return sanitizeHtml(html.join(''));
}

export function generateSafeId(prefix = 'id'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}
