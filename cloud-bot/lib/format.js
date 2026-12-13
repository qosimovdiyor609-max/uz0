// Model answers use Markdown; Telegram shows it raw unless converted. Telegram HTML is the safest target.
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function toTelegramHtml(markdown) {
  const code = [];
  let html = escape(markdown).replace(/```(?:\w+)?\n?([\s\S]*?)```/g, (_, body) => {
    code.push(`<pre>${body.trim()}</pre>`);
    return `\u0000${code.length - 1}\u0000`;
  });
  html = html
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
    .replace(/__([^_\n]+)__/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/gm, '$1<i>$2</i>')
    .replace(/^#{1,6}\s+(.+)$/gm, '<b>$1</b>')
    .replace(/^\s*[-*]\s+/gm, '• ');
  return html.replace(/\u0000(\d+)\u0000/g, (_, index) => code[Number(index)]);
}
