window.__ModuleLoader__.load({
  id: 'dsh-drop-preview',
  factory: (require) => {
    const React = require('react');
    const h = React.createElement;
    const SOURCE = 'dsh-drop-preview';
    const API = '/dsh-drop-preview/v1';
    const VISION_API = '/dsh-drop-preview/v1/recognize';
    const SCREENSHOT_VISION_PROMPT = '你是一名专业的图像识别助手。请仔细观察用户提供的图片，并完成以下任务：\n1. 详细描述图片中的主要内容、物体、人物、文字、界面元素等。\n2. 如果图片包含文字（代码、报错信息、UI 文本、文档、表格等），请逐字准确地转录所有可见文字。\n3. 如果图片是截图（程序界面、终端、网页、图表、日志等），请重点描述其功能、状态和关键信息。\n请用清晰、结构化、便于后续理解和引用原文的方式输出识别结果。\n输出要求：完整转录模式必须逐字转录图片中的全部可见文字（代码、报错、UI、文档、表格、日志等），不要省略、不要概括；描述部分保持结构化。\n完整转录：请输出图片中的全部信息，逐字准确。';
    const VISION_QUICK_PROMPT = '这是一张桌面截图。请用简洁的中文总结屏幕上的主要内容：当前窗口/应用、界面状态、关键文字（标题、报错、按钮、代码片段等）。不要逐字转录所有文字，300 字以内。';
    let recognitionMode = 'full';
    function setRecognitionMode(mode) {
      recognitionMode = mode === 'quick' ? 'quick' : 'full';
      changed();
    }
    function getRecognitionMode() {
      return recognitionMode;
    }
    function parseCssColor(value) {
      const s = String(value).trim();
      if (s.startsWith('#')) {
        let hex = s.slice(1);
        if (hex.length === 3 || hex.length === 4) hex = hex.split('').map(ch => ch + ch).join('');
        if (hex.length === 6) {
          return { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16), a: 1 };
        }
        if (hex.length === 8) {
          return {
            r: parseInt(hex.slice(0, 2), 16),
            g: parseInt(hex.slice(2, 4), 16),
            b: parseInt(hex.slice(4, 6), 16),
            a: parseInt(hex.slice(6, 8), 16) / 255,
          };
        }
        return null;
      }
      const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(s);
      if (m) {
        const alpha = m[4] === undefined ? 1 : (m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]));
        return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: alpha };
      }
      return null;
    }
    /** 读取当前主题 CSS 变量并合成为完全不透明的实色；取不到/纯透明时返回兜底实色。 */
    function themeColor(name, fallback) {
      try {
        if (typeof document === 'undefined' || !document.body) return fallback;
        const raw = getComputedStyle(document.body).getPropertyValue(name).trim();
        if (!raw || raw === 'transparent') return fallback;
        const color = parseCssColor(raw);
        if (color === null) return raw;
        if (color.a >= 0.999) return `rgb(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)})`;
        const dark = document.body.getAttribute('data-ds-dark-theme') !== null;
        const backdrop = dark ? [0, 0, 0] : [255, 255, 255];
        const r = Math.round(color.r * color.a + backdrop[0] * (1 - color.a));
        const g = Math.round(color.g * color.a + backdrop[1] * (1 - color.a));
        const b = Math.round(color.b * color.a + backdrop[2] * (1 - color.a));
        return `rgb(${r}, ${g}, ${b})`;
      } catch {
        return fallback;
      }
    }
    const records = new Map();
    const listeners = new Set();
    let revision = 0;

    const css = `
      .dshca-wrap{position:relative;display:inline-flex;align-items:center}
      .dshca-button{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer;padding:0}
      .dshca-button:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
      .dshca-button:disabled{opacity:.4;cursor:default}
      .dshca-menu{position:absolute;left:0;bottom:34px;z-index:20;min-width:142px;padding:5px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);box-shadow:var(--dsw-shadow-lv3);display:grid;gap:2px}
      .dshca-menu button{border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:28px;text-align:left;padding:0 9px;cursor:pointer;white-space:nowrap}
      .dshca-menu button:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dshca-dock{box-sizing:border-box;width:calc(100% - 32px);max-width:var(--dsh-composer-card-max-width,960px);margin:0 auto;display:flex;flex-wrap:wrap;gap:6px;padding:0 2px 6px}
      .dshca-chip{max-width:100%;min-width:min(180px,100%);height:32px;box-sizing:border-box;display:flex;align-items:center;gap:7px;padding:0 7px 0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-specific-tip);color:var(--dsw-alias-label-primary);font-size:12px}
      .dshca-chip[data-status=uploading]{border-color:var(--dsw-alias-state-business-primary)}
      .dshca-chip[data-status=error]{border-color:var(--dsw-alias-state-error-primary)}
      .dshca-chip-icon{flex:none;display:inline-flex;align-items:center;color:var(--dsw-alias-label-secondary)}
      .dshca-chip-icon svg{width:14px;height:14px}
      .dshca-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:320px}
      .dshca-meta{flex:none;color:var(--dsw-alias-label-caption);white-space:nowrap}
      .dshca-remove{flex:none;width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:50%;background:transparent;color:var(--dsw-alias-label-caption);cursor:pointer;padding:0;font-size:16px;line-height:1}
      .dshca-remove:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
      .dshca-error{max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-state-error-primary)}
      .dshca-settings{display:flex;flex-direction:column;gap:18px;width:100%;color:var(--dsw-alias-label-primary)}
      .dshca-settings-head{display:flex;flex-direction:column;gap:5px}
      .dshca-settings-title{font-size:18px;line-height:26px;font-weight:600}
      .dshca-settings-copy{max-width:620px;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:20px}
      .dshca-settings-card{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:16px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1)}
      .dshca-settings-scope{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:-10px;color:var(--dsw-alias-label-secondary);font-size:12px}
      .dshca-stat{display:flex;flex-direction:column;gap:4px;min-width:0}
      .dshca-stat strong{font-size:20px;line-height:28px;font-weight:600;font-variant-numeric:tabular-nums}
      .dshca-stat span{color:var(--dsw-alias-label-caption);font-size:12px}
      .dshca-settings-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .dshca-settings-action{height:32px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}
      .dshca-settings-action:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dshca-settings-action[data-danger=true]{color:var(--dsw-alias-state-error-primary)}
      .dshca-settings-action:disabled{opacity:.45;cursor:default}
      .dshca-settings-status{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px}
      @media(max-width:720px){.dshca-settings-card{grid-template-columns:1fr}.dshca-dock{width:calc(100% - 16px)}}
      .dshca-notice-overlay{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45)}
      .dshca-notice{width:min(420px,calc(100vw - 48px));box-sizing:border-box;padding:18px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-base);box-shadow:var(--dsw-shadow-lv3);display:flex;flex-direction:column;gap:10px;color:var(--dsw-alias-label-primary)}
      .dshca-notice-title{font-size:15px;font-weight:600}
      .dshca-notice-copy{font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
      .dshca-notice-check{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary);cursor:pointer;user-select:none}
      .dshca-notice-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px}
      .dshca-notice-actions button{height:30px;padding:0 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}
      .dshca-notice-actions button:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dshca-notice-actions .dshca-notice-ok{background:var(--dsw-alias-state-business-primary);border-color:transparent;color:#fff}
      .dshca-toast{position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:100;max-width:min(560px,calc(100vw - 48px));box-sizing:border-box;padding:9px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);box-shadow:var(--dsw-shadow-lv3);color:var(--dsw-alias-label-primary);font-size:13px;line-height:18px;pointer-events:none;opacity:0;transition:opacity .18s ease}
      .dshca-toast[data-show=true]{opacity:1}
      .dshca-chat-attachments{display:flex;flex-wrap:wrap;gap:6px;padding:0}
      .dshca-chat-chip{position:relative;max-width:100%;min-width:0;height:30px;box-sizing:border-box;display:inline-flex;align-items:center;gap:7px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-specific-tip);color:var(--dsw-alias-label-primary);font-size:12px;cursor:pointer}
      .dshca-chat-chip:hover{border-color:var(--dsw-alias-state-business-primary)}
      .dshca-chat-chip-icon{flex:none;display:inline-flex;align-items:center;color:var(--dsw-alias-label-secondary)}
      .dshca-chat-chip-icon svg{width:14px;height:14px}
      .dshca-chat-chip-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .dshca-chat-chip-meta{flex:none;color:var(--dsw-alias-label-caption);white-space:nowrap}
      .dshca-chat-tip{display:none;position:absolute;bottom:calc(100% + 6px);left:0;z-index:40;min-width:260px;max-width:min(520px,78vw);box-sizing:border-box;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);box-shadow:var(--dsw-shadow-lv3);font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;word-break:break-all;pointer-events:none}
      .dshca-chat-chip:hover .dshca-chat-tip{display:block}
      [data-paste-folded="1"]{display:none!important}
      .dshca-chat-usertext{flex:0 0 100%;white-space:pre-wrap;word-break:break-word;color:inherit;font:inherit}
    `;

    const previewCss = `
      .dshdp-overlay{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-overlay, rgba(0,0,0,.55))}
      .dshdp-card{width:calc(100vw - 32px);height:calc(100vh - 32px);box-sizing:border-box;display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1);border-radius:16px;background:var(--dsw-alias-bg-base);box-shadow:var(--dsw-shadow-lv3);color:var(--dsw-alias-label-primary);overflow:hidden}
      .dshdp-head{display:flex;align-items:center;gap:12px;padding:16px 20px 0}
      .dshdp-head-title{font-size:17px;font-weight:600}
      .dshdp-sub{padding:6px 20px 0;font-size:12px;color:var(--dsw-alias-label-secondary)}
      .dshdp-list{flex:1;overflow:auto;padding:12px 20px;display:flex;flex-direction:column;gap:10px}
      .dshdp-item{display:flex;gap:12px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
      .dshdp-thumb{flex:none;width:220px;height:220px;display:flex;align-items:center;justify-content:center;border-radius:10px;overflow:hidden;background:var(--dsw-alias-bg-base);font-size:48px}
      .dshdp-thumb img{max-width:100%;max-height:100%;object-fit:contain}
      .dshdp-body{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
      .dshdp-name{font-size:14px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .dshdp-meta{font-size:11px;color:var(--dsw-alias-label-caption)}
      .dshdp-text{flex:1;min-height:140px;max-height:62vh;overflow:auto;margin:4px 0 0;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:12px;line-height:1.6;white-space:pre-wrap;word-break:break-word;color:var(--dsw-alias-label-secondary)}
      .dshdp-md{flex:1;min-height:140px;max-height:62vh;overflow:auto;margin:4px 0 0;padding:12px 14px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);font-size:13px;line-height:1.65;color:var(--dsw-alias-label-primary)}
      .dshdp-md h1,.dshdp-md h2,.dshdp-md h3,.dshdp-md h4{line-height:1.35;margin:10px 0 6px}
      .dshdp-md h1{font-size:20px}
      .dshdp-md h2{font-size:17px}
      .dshdp-md h3{font-size:15px}
      .dshdp-md p{margin:6px 0}
      .dshdp-md ul,.dshdp-md ol{margin:6px 0;padding-left:22px}
      .dshdp-md code{background:var(--dsw-alias-bg-layer-1);border-radius:5px;padding:1px 5px;font-family:ui-monospace,Consolas,monospace;font-size:12px}
      .dshdp-md pre{margin:8px 0;padding:10px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);overflow:auto}
      .dshdp-md pre code{padding:0;background:transparent}
      .dshdp-md blockquote{margin:8px 0;padding:2px 12px;border-left:3px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary)}
      .dshdp-md img{max-width:100%;max-height:340px;object-fit:contain;border-radius:8px;margin:6px 0;display:block}
      .dshdp-md-img-missing{display:inline-block;margin:6px 0;padding:8px 12px;border:1px dashed var(--dsw-alias-state-error-primary);border-radius:8px;color:var(--dsw-alias-state-error-primary);font-size:12px}
      .dshdp-md-table-wrap{overflow:auto;margin:8px 0}
      .dshdp-md table{border-collapse:collapse;font-size:12px}
      .dshdp-md th,.dshdp-md td{border:1px solid var(--dsw-alias-border-l1);padding:5px 9px}
      .dshdp-md a{color:var(--dsw-alias-state-business-primary)}
      .dshdp-viewer{position:fixed;inset:0;z-index:300;background:var(--dsw-alias-bg-overlay, rgba(0,0,0,.88));display:flex;align-items:center;justify-content:center}
      .dshdp-viewer-stage{display:flex;align-items:center;justify-content:center;width:100%;height:100%;cursor:grab;user-select:none}
      .dshdp-viewer-stage img{max-width:94vw;max-height:84vh;object-fit:contain;user-select:none;-webkit-user-drag:none}
      .dshdp-viewer-bar{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);display:flex;gap:8px;padding:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-base);backdrop-filter:blur(6px);z-index:301;color:var(--dsw-alias-label-primary)}
      .dshdp-viewer-bar .dshdp-btn{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l1);white-space:nowrap}
      .dshdp-viewer-bar .dshdp-btn:hover{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
      .dshdp-md-img{cursor:zoom-in}
      .dshdp-thumb img{cursor:zoom-in}
      .dshdp-badge{display:inline-flex;align-items:center;align-self:flex-start;height:20px;padding:0 8px;border-radius:999px;background:var(--dsw-specific-tip);color:var(--dsw-alias-label-secondary);font-size:11px}
      .dshdp-foot{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;padding:14px 20px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}
      .dshdp-foot .dshdp-btn{flex-shrink:0;white-space:nowrap;font-size:13px}
      .dshdp-win-card{position:relative}
      .dshdp-close-confirm{position:absolute;inset:0;z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;background:var(--dsw-alias-bg-base);border-radius:16px;text-align:center}
      .dshdp-close-confirm-text{font-size:14px;color:var(--dsw-alias-label-primary);line-height:1.6}
      .dshdp-close-confirm-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}
      .dshdp-btn{height:34px;padding:0 18px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;cursor:pointer}
      .dshdp-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dshdp-primary{background:var(--dsw-alias-state-business-primary);border-color:transparent;color:#fff}
      .dshdp-primary:disabled{opacity:.55;cursor:default}
      .dshdp-box{box-sizing:border-box;width:calc(100% - 32px);max-width:var(--dsh-composer-card-max-width,960px);margin:0 auto;padding:0 2px 6px}
      .dshdp-box-toggle{display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer}
      .dshdp-box-toggle:hover{background:var(--dsw-alias-interactive-bg-hover)}
      .dshdp-box-count{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:var(--dsw-alias-state-business-primary);color:#fff;font-size:11px}
      .dshdp-box-panel{margin-top:6px;padding:10px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:8px}
      .dshdp-box-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px;max-height:248px;overflow:auto;padding:2px}
      .dshdp-box-card{position:relative;display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px 8px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);cursor:pointer;overflow:hidden}
      .dshdp-box-card:hover{border-color:var(--dsw-alias-state-business-primary)}
      .dshdp-box-thumb{width:58px;height:58px;display:flex;align-items:center;justify-content:center;border-radius:9px;overflow:hidden;background:var(--dsw-alias-bg-layer-1);font-size:26px}
      .dshdp-box-thumb img{max-width:100%;max-height:100%;object-fit:contain}
      .dshdp-box-card-name{width:100%;font-size:11px;line-height:1.35;color:var(--dsw-alias-label-primary);text-align:center;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;word-break:break-all}
      .dshdp-box-card-size{font-size:10px;color:var(--dsw-alias-label-caption)}
      .dshdp-box-card-del{position:absolute;top:5px;right:5px;width:20px;height:20px;display:none;align-items:center;justify-content:center;border:0;border-radius:50%;background:var(--dsw-alias-bg-base);box-shadow:var(--dsw-shadow-lv1);color:var(--dsw-alias-label-caption);font-size:12px;cursor:pointer}
      .dshdp-box-card:hover .dshdp-box-card-del{display:inline-flex}
      .dshdp-box-card-del:hover{color:var(--dsw-alias-state-error-primary)}
      .dshdp-box-card-rec{position:absolute;top:5px;right:28px;height:20px;padding:0 7px;display:none;align-items:center;justify-content:center;border:0;border-radius:6px;background:var(--dsw-alias-state-business-primary);color:#fff;font-size:10px;cursor:pointer}
      .dshdp-box-card:hover .dshdp-box-card-rec{display:inline-flex}
      .dshdp-box-card-rec:hover{opacity:.85}
      .dshdp-box-actions{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .dshdp-box-hint{font-size:11px;color:var(--dsw-alias-label-caption)}
      .dshdp-box-clear{border:0;background:transparent;color:var(--dsw-alias-label-caption);font:inherit;font-size:12px;cursor:pointer}
      .dshdp-box-clear:hover{color:var(--dsw-alias-state-error-primary)}
      .dshdp-box-mode{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;padding:4px 10px;cursor:pointer;white-space:nowrap}
      .dshdp-box-mode:hover{border-color:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-label-primary)}
      .dshdp-box-empty{padding:16px;text-align:center;color:var(--dsw-alias-label-caption);font-size:12px}
      .dshca-split{gap:2px}
      .dshdp-win-card{width:min(560px,92vw);height:auto;max-height:70vh}
      .dshdp-win-list{max-height:56vh;overflow:auto;display:grid;gap:4px;padding:10px 14px}
      .dshdp-win-item{display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;text-align:left;cursor:pointer}
      .dshdp-win-item:hover{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-interactive-bg-hover)}
      .dshdp-win-title{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .dshdp-win-size{flex:none;font-size:11px;color:var(--dsw-alias-label-caption)}
      .dshdp-win-thumb{flex:none;width:120px;height:54px;display:flex;align-items:center;justify-content:center;border-radius:6px;overflow:hidden;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-caption);font-size:11px}
      .dshdp-win-thumb img{display:block;width:120px;height:auto;max-height:54px;object-fit:contain}
      .dshdp-shot-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;padding:14px;overflow:auto}
      .dshdp-shot-image{display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-1);border-radius:10px;overflow:auto;max-height:50vh;min-height:120px}
      .dshdp-shot-image img{max-width:100%;max-height:50vh;object-fit:contain;cursor:zoom-in}
      .dshdp-shot-text{min-height:120px;max-height:50vh;overflow:auto;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.6;white-space:pre-wrap;word-break:break-word}
      .dshdp-shot-empty,.dshdp-shot-error{display:flex;align-items:center;justify-content:center;height:100%;min-height:120px;color:var(--dsw-alias-label-caption);font-size:13px;text-align:center}
      .dshdp-shot-error{color:var(--dsw-alias-state-error-primary)}
      .dshdp-rec-progress{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);width:min(520px,86vw);padding:12px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-base);backdrop-filter:blur(6px);z-index:302;color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-shadow-lv3)}
      .dshdp-rec-progress-label{font-size:12px;line-height:1.4;margin-bottom:8px}
      .dshdp-rec-bar{height:8px;border-radius:999px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
      .dshdp-rec-bar-fill{height:100%;width:0;border-radius:999px;background:linear-gradient(90deg,var(--dsw-alias-state-business-primary),#22d3ee);transition:width .35s ease}
      .dshdp-rec-bar-fill.pulse{animation:dshdpRecPulse 1.3s ease-in-out infinite}
      @keyframes dshdpRecPulse{0%,100%{opacity:1}50%{opacity:.45}}
      .dshdp-rec-result{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);width:min(680px,88vw);max-height:46vh;overflow:auto;padding:12px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-base);backdrop-filter:blur(6px);z-index:302;color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.6;white-space:pre-wrap;word-break:break-word;box-shadow:var(--dsw-shadow-lv3)}
      .dshdp-rec-result-head{font-size:12px;font-weight:600;margin-bottom:8px;color:var(--dsw-alias-state-success-primary, #9fe7b5);white-space:normal}
      .dshdp-shot-rec{padding:10px 12px}
      .dshdp-shot-rec-label{font-size:12px;margin-bottom:8px;color:var(--dsw-alias-label-secondary)}
      @media(max-width:720px){.dshdp-thumb{width:120px;height:120px}.dshdp-text{max-height:42vh}.dshdp-shot-body{grid-template-columns:1fr}}
    `;
    if (document.querySelector('style[data-plugin-css="dsh-drop-preview"]') === null) {
      const applySolidTheme = () => {
        document.documentElement.style.setProperty('--dshdp-bg-base', themeColor('--dsw-alias-bg-layer-2', '#151517'));
        document.documentElement.style.setProperty('--dshdp-bg-layer', themeColor('--dsw-alias-bg-layer-1', '#20242e'));
        document.documentElement.style.setProperty('--dshdp-bg-overlay', themeColor('--dsw-alias-bg-overlay', 'rgba(0, 0, 0, 0.62)'));
      };
      applySolidTheme();
      setTimeout(applySolidTheme, 300);
      setTimeout(applySolidTheme, 1500);
      if (typeof MutationObserver !== 'undefined' && document.body) {
        const themeObserver = new MutationObserver(() => applySolidTheme());
        themeObserver.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme'] });
      }
      const themedCss = (css + '\n' + previewCss)
        .replaceAll('var(--dsw-alias-bg-base)', 'var(--dshdp-bg-base, #151517)')
        .replaceAll('var(--dsw-alias-bg-layer-1)', 'var(--dshdp-bg-layer, #20242e)')
        .replaceAll('var(--dsw-alias-bg-overlay', 'var(--dshdp-bg-overlay');
      const style = document.createElement('style');
      style.dataset.plugin = 'dsh-drop-preview';
      style.dataset.pluginCss = 'dsh-drop-preview';
      style.textContent = themedCss;
      document.head.appendChild(style);
    }
    // 请求持久化存储：降低文件盒大图被浏览器配额回收或拒绝的风险
    if (typeof navigator !== 'undefined' && typeof navigator.storage?.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }

    function changed() {
      revision += 1;
      for (const listener of [...listeners]) listener();
    }

    function useRevision() {
      return React.useSyncExternalStore(
        listener => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        () => revision,
        () => revision,
      );
    }

    function id() {
      return globalThis.crypto?.randomUUID?.()
        ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    }

    function humanBytes(value) {
      if (value < 1024) return `${value} B`;
      const units = ['KiB', 'MiB', 'GiB', 'TiB'];
      let next = value / 1024;
      let unit = units[0];
      for (let index = 1; index < units.length && next >= 1024; index += 1) {
        next /= 1024;
        unit = units[index];
      }
      return `${next >= 10 ? next.toFixed(0) : next.toFixed(1)} ${unit}`;
    }

    function compactReferenceLabel(label) {
      const prefix = label.length > 8 ? `${label.slice(0, 8)}…` : label;
      return `📎 ${prefix}`;
    }

    function normalizeRelativePath(value, fallback) {
      const path = (value || fallback).replaceAll('\\', '/').replace(/^\/+/, '');
      const parts = path.split('/').filter(Boolean);
      if (parts.length === 0 || parts.some(part => part === '.' || part === '..')) {
        throw new Error(`Unsafe attachment path: ${path}`);
      }
      return parts.join('/');
    }

    function validateItems(items) {
      if (items.length === 0) throw new Error('No files were selected');
      if (items.length > 10_000) throw new Error('Selection exceeds 10,000 files');
      let total = 0;
      const paths = new Set();
      for (const item of items) {
        if (item.path.split('/').length > 64) throw new Error(`${item.path} exceeds 64 directory levels`);
        if (item.file.size > 1024 ** 3) throw new Error(`${item.path} exceeds 1 GiB`);
        total += item.file.size;
        if (total > 2 * 1024 ** 3) throw new Error('Selection exceeds 2 GiB');
        if (paths.has(item.path)) throw new Error(`Duplicate attachment path: ${item.path}`);
        paths.add(item.path);
      }
      return total;
    }

    function filesFromList(list) {
      return [...list].map(file => ({
        file,
        path: normalizeRelativePath(file.webkitRelativePath, file.name),
      }));
    }

    function entryFile(entry) {
      return new Promise((resolve, reject) => entry.file(resolve, reject));
    }

    async function readAllEntries(reader) {
      const output = [];
      while (true) {
        const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
        if (batch.length === 0) return output;
        output.push(...batch);
      }
    }

    async function walkEntry(entry, prefix = '') {
      const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isFile) {
        const file = await entryFile(entry);
        return [{ file, path: normalizeRelativePath(relative, file.name) }];
      }
      if (!entry.isDirectory) return [];
      const children = await readAllEntries(entry.createReader());
      const nested = await Promise.all(children.map(child => walkEntry(child, relative)));
      return nested.flat();
    }

    async function filesFromDrop(dataTransfer) {
      const itemEntries = [...dataTransfer.items]
        .filter(item => item.kind === 'file')
        .map(item => item.webkitGetAsEntry?.())
        .filter(Boolean);
      if (itemEntries.length === 0) return filesFromList(dataTransfer.files);
      const nested = await Promise.all(itemEntries.map(entry => walkEntry(entry)));
      return nested.flat();
    }

    async function responseJson(response) {
      let value;
      try {
        value = await response.json();
      } catch {
        throw new Error(`Attachment Host returned HTTP ${response.status}`);
      }
      if (!response.ok || value?.ok !== true) {
        const detail = typeof value?.error === 'string'
          ? value.error
          : typeof value?.error?.message === 'string'
            ? value.error.message
            : `Attachment Host returned HTTP ${response.status}`;
        throw new Error(detail);
      }
      return value;
    }

    function modelMessage(committed) {
      const visible = committed.files.slice(0, 50);
      const lines = [
        // Leading/trailing blank lines keep the markers on their own lines
        // even when the user typed words right before/after the chip.
        '',
        '==== DSH_PASTE_INPUT_V1 ====',
        committed.root,
        '',
        `Files: ${committed.files.length}`,
        `Manifest: ${committed.manifest.slice(committed.root.length + 1)}`,
        'Attached files (paths are relative to the root above):',
        ...visible.map(file => `- ${JSON.stringify(file.actualPath)} (${humanBytes(file.size)})${file.originalPath === file.actualPath ? '' : `; original=${JSON.stringify(file.originalPath)}`}`),
      ];
      if (committed.files.length > visible.length) {
        lines.push(`- ... ${committed.files.length - visible.length} more; read the manifest for the complete mapping`);
      }
      lines.push('==== END DSH_PASTE_INPUT ====', '');
      return lines.join('\n');
    }

    async function upload(record, signal) {
      if (record.committed !== undefined) return record.modelText;
      if (record.inflight !== undefined) return record.inflight;
      const task = (async () => {
        record.status = 'uploading';
        record.error = undefined;
        record.uploaded = 0;
        changed();
        let batchId;
        try {
          const created = await responseJson(await fetch(`${API}/batches`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              sessionId: record.sessionId,
              files: record.items.map(item => ({
                path: item.path,
                size: item.file.size,
                type: item.file.type,
                lastModified: item.file.lastModified,
              })),
            }),
            signal,
          }));
          batchId = created.batchId;
          let cursor = 0;
          const worker = async () => {
            while (cursor < record.items.length) {
              const index = cursor++;
              const item = record.items[index];
              await responseJson(await fetch(`${API}/batches/${encodeURIComponent(batchId)}/files/${index}`, {
                method: 'PUT',
                headers: { 'content-type': 'application/octet-stream' },
                body: item.file,
                signal,
              }));
              record.uploaded += 1;
              changed();
            }
          };
          await Promise.all(Array.from({ length: Math.min(2, record.items.length) }, worker));
          const committed = await responseJson(await fetch(
            `${API}/batches/${encodeURIComponent(batchId)}/commit`,
            { method: 'POST', signal },
          ));
          record.committed = committed;
          record.modelText = modelMessage(committed);
          record.status = 'uploaded';
          changed();
          return record.modelText;
        } catch (cause) {
          if (batchId !== undefined) {
            fetch(`${API}/batches/${encodeURIComponent(batchId)}`, { method: 'DELETE' }).catch(() => {});
          }
          record.status = 'error';
          record.error = cause instanceof Error ? cause.message : String(cause);
          changed();
          throw cause;
        } finally {
          record.inflight = undefined;
        }
      })();
      record.inflight = task;
      return task;
    }

    function pick(kind, onFiles, onError) {
      const input = document.createElement('input');
      input.type = 'file';
      input.multiple = true;
      if (kind === 'folder') input.setAttribute('webkitdirectory', '');
      input.addEventListener('change', () => {
        try {
          onFiles(filesFromList(input.files ?? []));
        } catch (cause) {
          onError(cause);
        }
      }, { once: true });
      input.click();
    }

        // ── paste support: clipboard files (screenshots, copied images) ──────────
    const NOTICE_KEY = 'dsh-paste-input.notice-dismissed.v1';
    let noticeDismissed = false;
    try { noticeDismissed = localStorage.getItem(NOTICE_KEY) === '1'; } catch { /* storage unavailable */ }

    function showToast(message) {
      const toast = document.createElement('div');
      toast.className = 'dshca-toast';
      toast.textContent = message;
      document.body.appendChild(toast);
      requestAnimationFrame(() => { toast.dataset.show = 'true'; });
      setTimeout(() => {
        toast.dataset.show = 'false';
        setTimeout(() => toast.remove(), 220);
      }, 4000);
    }

    const TEXT_EXTENSIONS = new Set(['md','markdown','txt','log','json','js','mjs','cjs','ts','tsx','jsx','py','css','html','htm','xml','yaml','yml','toml','ini','conf','csv','tsv','sh','bat','ps1','sql','java','c','cpp','h','go','rs','rb','php','vue','svelte']);
    const IMAGE_EXTENSIONS = new Set(['png','jpg','jpeg','gif','webp','svg','bmp','ico','avif']);

    function fileKind(file) {
      const dot = file.name.lastIndexOf('.');
      const ext = (dot === -1 ? '' : file.name.slice(dot + 1)).toLowerCase();
      if (file.type.startsWith('image/') || IMAGE_EXTENSIONS.has(ext)) return 'image';
      if (file.type.startsWith('text/') || TEXT_EXTENSIONS.has(ext)) return 'text';
      return 'other';
    }

    const MAX_PREVIEW_BYTES = 1024 * 1024;
    const MAX_PREVIEW_CHARS = 500000;

    function previewText(file) {
      return new Promise(resolve => {
        const reader = new FileReader();
        const slice = file.size > MAX_PREVIEW_BYTES ? file.slice(0, MAX_PREVIEW_BYTES) : file;
        reader.onload = () => {
          const text = String(reader.result ?? '');
          resolve({
            text: text.length > MAX_PREVIEW_CHARS ? text.slice(0, MAX_PREVIEW_CHARS) : text,
            truncated: text.length > MAX_PREVIEW_CHARS || file.size > MAX_PREVIEW_BYTES,
          });
        };
        reader.onerror = () => resolve({ text: '', truncated: false });
        reader.readAsText(slice);
      });
    }

    function previewImage(file) {
      return new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
      });
    }

    function escapeHtml(value) {
      return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function renderInline(text, resolveImage) {
      let out = escapeHtml(text);
      out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (match, alt, src) => {
        const key = resolveImage(src) ?? src;
        return `<img class="dshdp-md-img" data-src-key="${escapeHtml(key)}" alt="${escapeHtml(alt || '')}" loading="lazy">`;
      });
      out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, textValue, url) =>
        `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${textValue}</a>`);
      out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
      out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return out;
    }

    function renderTable(rows) {
      if (rows.length === 0) return '';
      const head = rows[0];
      const body = rows.slice(1).filter(row => row.length === head.length);
      const thead = `<thead><tr>${head.map(cell => `<th>${escapeHtml(cell)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${body.map(row => `<tr>${row.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody>`;
      return `<div class="dshdp-md-table-wrap"><table>${thead}${tbody}</table></div>`;
    }

    function renderMarkdown(text, resolveImage) {
      const lines = text.split(/\r?\n/);
      const html = [];
      let listType = null;
      let inCode = false;
      let codeLang = '';
      let codeBuf = [];
      let inTable = false;
      let tableRows = [];
      const closeList = () => {
        if (listType !== null) {
          html.push(`</${listType}>`);
          listType = null;
        }
      };
      const flushTable = () => {
        if (inTable) {
          html.push(renderTable(tableRows));
          inTable = false;
          tableRows = [];
        }
      };
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i];
        const codeMatch = /^```(.*)$/.exec(line);
        if (codeMatch !== null) {
          if (!inCode) {
            inCode = true;
            codeLang = codeMatch[1].trim();
            codeBuf = [];
          } else {
            inCode = false;
            html.push(`<pre><code${codeLang === '' ? '' : ` data-lang="${escapeHtml(codeLang)}"`}>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
          }
          continue;
        }
        if (inCode) {
          codeBuf.push(line);
          continue;
        }
        const heading = /^(#{1,6})\s+(.*)$/.exec(line);
        if (heading !== null) {
          closeList();
          flushTable();
          const level = heading[1].length;
          html.push(`<h${level}>${renderInline(heading[2], resolveImage)}</h${level}>`);
          continue;
        }
        if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
          closeList();
          flushTable();
          html.push('<hr>');
          continue;
        }
        const quote = /^\s*>\s?(.*)$/.exec(line);
        if (quote !== null) {
          closeList();
          flushTable();
          html.push(`<blockquote>${renderInline(quote[1], resolveImage)}</blockquote>`);
          continue;
        }
        const ul = /^\s*[-*+]\s+(.*)$/.exec(line);
        if (ul !== null) {
          flushTable();
          if (listType !== 'ul') {
            closeList();
            html.push('<ul>');
            listType = 'ul';
          }
          html.push(`<li>${renderInline(ul[1], resolveImage)}</li>`);
          continue;
        }
        const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
        if (ol !== null) {
          flushTable();
          if (listType !== 'ol') {
            closeList();
            html.push('<ol>');
            listType = 'ol';
          }
          html.push(`<li>${renderInline(ol[1], resolveImage)}</li>`);
          continue;
        }
        if (/^\s*\|.*\|\s*$/.test(line)) {
          const cells = line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim());
          if (!inTable) {
            inTable = true;
            tableRows = [cells];
          } else if (!(/^:?-{2,}:?$/.test(cells[0]) && cells.length === tableRows[0].length)) {
            tableRows.push(cells);
          }
          continue;
        }
        flushTable();
        if (line.trim() === '') {
          closeList();
          continue;
        }
        closeList();
        html.push(`<p>${renderInline(line, resolveImage)}</p>`);
      }
      if (inCode) {
        html.push(`<pre><code${codeLang === '' ? '' : ` data-lang="${escapeHtml(codeLang)}"`}>${escapeHtml(codeBuf.join('\n'))}</code></pre>`);
      }
      flushTable();
      closeList();
      return html.join('\n');
    }

    function resolveImageKey(src, currentPath, pathMap) {
      let target = src;
      try { target = decodeURIComponent(src); } catch { /* keep raw */ }
      target = target.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
      const slash = currentPath.lastIndexOf('/');
      const base = slash === -1 ? '' : currentPath.slice(0, slash);
      const parts = [...(base === '' ? [] : base.split('/')), ...target.split('/')];
      const resolved = [];
      for (const part of parts) {
        if (part === '' || part === '.') continue;
        if (part === '..') {
          resolved.pop();
          continue;
        }
        resolved.push(part);
      }
      const key = resolved.join('/');
      return pathMap.has(key) ? key : src;
    }

    function openImageViewer(src, alt, options = {}) {
      const overlay = document.createElement('div');
      overlay.className = 'dshdp-viewer';
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', alt || 'Image viewer');
      const stage = document.createElement('div');
      stage.className = 'dshdp-viewer-stage';
      const img = document.createElement('img');
      img.src = src;
      img.alt = alt || '';
      stage.appendChild(img);
      const bar = document.createElement('div');
      bar.className = 'dshdp-viewer-bar';
      const progress = document.createElement('div');
      progress.className = 'dshdp-rec-progress';
      progress.style.display = 'none';
      const progressLabel = document.createElement('div');
      progressLabel.className = 'dshdp-rec-progress-label';
      const progressBar = document.createElement('div');
      progressBar.className = 'dshdp-rec-bar';
      const progressFill = document.createElement('div');
      progressFill.className = 'dshdp-rec-bar-fill';
      progressBar.appendChild(progressFill);
      progress.appendChild(progressLabel);
      progress.appendChild(progressBar);
      const result = document.createElement('div');
      result.className = 'dshdp-rec-result';
      result.style.display = 'none';
      overlay.style.background = themeColor('--dsw-alias-bg-overlay', 'rgba(0, 0, 0, 0.62)');
      bar.style.background = themeColor('--dsw-alias-bg-layer-2', '#151517');
      bar.style.color = themeColor('--dsw-alias-label-primary', '#e8e8e8');
      progress.style.background = themeColor('--dsw-alias-bg-layer-2', '#151517');
      progress.style.color = themeColor('--dsw-alias-label-primary', '#e8e8e8');
      result.style.background = themeColor('--dsw-alias-bg-layer-2', '#151517');
      result.style.color = themeColor('--dsw-alias-label-primary', '#e8e8e8');
      let scale = 1;
      let rotation = 0;
      let tx = 0;
      let ty = 0;
      const apply = () => {
        img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale}) rotate(${rotation}deg)`;
      };
      const makeButton = (label, handler) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dshdp-btn';
        button.textContent = label;
        button.addEventListener('click', handler);
        bar.appendChild(button);
        return button;
      };
      const close = () => {
        clearRecTimer();
        overlay.remove();
        document.removeEventListener('keydown', onKey);
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      makeButton('放大', () => {
        scale = Math.min(8, scale * 1.25);
        apply();
      });
      makeButton('缩小', () => {
        scale = Math.max(0.1, scale / 1.25);
        apply();
      });
      makeButton('旋转', () => {
        rotation = (rotation + 90) % 360;
        apply();
      });
      makeButton('复位', () => {
        scale = 1;
        rotation = 0;
        tx = 0;
        ty = 0;
        apply();
      });
      let recognizing = false;
      let recTimer = null;
      let recStarted = 0;
      const clearRecTimer = () => {
        if (recTimer !== null) {
          clearInterval(recTimer);
          recTimer = null;
        }
      };
      const setRecProgress = (label, pct, slow) => {
        progress.style.display = 'block';
        const seconds = Math.max(0, Math.round((Date.now() - recStarted) / 1000));
        if (pct >= 100) {
          clearRecTimer();
          progressFill.classList.remove('pulse');
          progressFill.style.transition = 'width .35s ease';
          progressFill.style.width = '100%';
          progressLabel.textContent = `${label} ✓（用时 ${seconds}s）`;
          return;
        }
        const shown = Math.min(99, Math.round(pct));
        progressFill.classList.add('pulse');
        progressFill.style.transition = slow ? 'width 1.1s linear' : 'width .35s ease';
        progressFill.style.width = `${Math.max(4, Math.min(90, shown))}%`;
        if (slow) {
          progressLabel.textContent = `${label} 已用时 ${seconds}s ${shown}%`;
          if (recTimer === null) {
            recTimer = setInterval(() => {
              const current = parseFloat(progressFill.style.width) || 4;
              const next = Math.min(90, current + 1.5);
              progressFill.style.width = `${next}%`;
              const elapsed = Math.max(0, Math.round((Date.now() - recStarted) / 1000));
              progressLabel.textContent = `${label} 已用时 ${elapsed}s ${Math.round(next)}%`;
            }, 1200);
          }
        } else {
          progressFill.style.transition = 'width .35s ease';
          progressFill.style.width = `${Math.max(4, Math.min(96, shown))}%`;
          progressLabel.textContent = `${label} ${shown}%`;
        }
      };
      const recognize = async () => {
        if (recognizing) return;
        recognizing = true;
        recStarted = Date.now();
        clearRecTimer();
        result.style.display = 'none';
        progress.style.display = 'block';
        try {
          const file = options.file ?? await fileFromSrc(img.src, options.fileName ?? alt ?? 'image.png');
          const text = await recognizeImageFile(file, undefined, setRecProgress);
          const textFile = visionTextFile(file.name || options.fileName || alt || 'image.png', text);
          try {
            await boxSave(textFile);
            if (typeof options.onSaved === 'function') await options.onSaved();
            else await notifyBoxSaved();
            result.textContent = '';
            const head = document.createElement('div');
            head.className = 'dshdp-rec-result-head';
            head.textContent = `识别完成，文本文件已存入文件盒：${textFile.name}`;
            result.appendChild(head);
            const body = document.createElement('div');
            body.textContent = text;
            result.appendChild(body);
            result.style.display = 'block';
          } catch (cause) {
            result.textContent = `识别完成，但文本文件存入文件盒失败：${cause instanceof Error ? cause.message : String(cause)}`;
            result.style.display = 'block';
          }
        } catch (cause) {
          progress.style.display = 'none';
          result.textContent = formatVisionError(cause);
          result.style.display = 'block';
        } finally {
          clearRecTimer();
          recognizing = false;
        }
      };
      makeButton('识别', recognize);
      makeButton('关闭', close);
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let origTx = 0;
      let origTy = 0;
      stage.addEventListener('mousedown', event => {
        dragging = true;
        startX = event.clientX;
        startY = event.clientY;
        origTx = tx;
        origTy = ty;
        stage.style.cursor = 'grabbing';
      });
      const onMove = event => {
        if (!dragging) return;
        tx = origTx + (event.clientX - startX);
        ty = origTy + (event.clientY - startY);
        apply();
      };
      const onUp = () => {
        dragging = false;
        stage.style.cursor = 'grab';
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
      overlay.addEventListener('wheel', event => {
        event.preventDefault();
        scale = Math.min(8, Math.max(0.1, scale * (event.deltaY < 0 ? 1.1 : 0.9)));
        apply();
      }, { passive: false });
      const onKey = event => {
        if (event.key === 'Escape') close();
      };
      document.addEventListener('keydown', onKey);
      overlay.appendChild(stage);
      overlay.appendChild(bar);
      overlay.appendChild(progress);
      overlay.appendChild(result);
      document.body.appendChild(overlay);
      apply();
    }

    const BOX_DB = 'dsh-drop-preview-box';
    const BOX_STORE = 'files';
    let boxDbPromise = undefined;
    function boxDb() {
      if (boxDbPromise !== undefined) return boxDbPromise;
      boxDbPromise = new Promise((resolve, reject) => {
        const request = indexedDB.open(BOX_DB, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(BOX_STORE)) db.createObjectStore(BOX_STORE, { keyPath: 'id' });
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB unavailable'));
      });
      return boxDbPromise;
    }
    function boxTransaction(mode) {
      return boxDb().then(db => db.transaction(BOX_STORE, mode).objectStore(BOX_STORE));
    }
    async function boxSave(file) {
      const store = await boxTransaction('readwrite');
      await new Promise((resolve, reject) => {
        const record = {
          id: id(),
          name: file.name,
          size: file.size,
          type: file.type,
          lastModified: file.lastModified,
          savedAt: new Date().toISOString(),
          blob: file,
        };
        const request = store.add(record);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    }
    /** 大图压缩后再存文件盒：最长边不超过 maxSide 像素、JPEG 编码，返回更小者。 */
    async function compressImageForBox(file, maxSide = 2560, quality = 0.88) {
      if (typeof file.type !== 'string' || !file.type.startsWith('image/')) return file;
      if (file.size < 1024 * 1024) return file;
      if (typeof document === 'undefined' || typeof document.createElement !== 'function') return file;
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error ?? new Error('read file failed'));
        reader.readAsDataURL(file);
      });
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('decode image failed'));
        img.src = dataUrl;
      });
      const naturalWidth = image.naturalWidth || image.width;
      const naturalHeight = image.naturalHeight || image.height;
      if (!(naturalWidth > 0) || !(naturalHeight > 0)) return file;
      const scale = Math.min(1, maxSide / Math.max(naturalWidth, naturalHeight));
      const width = Math.max(1, Math.round(naturalWidth * scale));
      const height = Math.max(1, Math.round(naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0, width, height);
      if (typeof canvas.toBlob !== 'function') return file;
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(value => {
          if (value !== null) resolve(value);
          else reject(new Error('encode image failed'));
        }, 'image/jpeg', quality);
      });
      const baseName = String(file.name).replace(/\.[a-z0-9]+$/i, '') || 'screenshot';
      const compressed = new File([blob], `${baseName}.jpg`, { type: 'image/jpeg', lastModified: file.lastModified });
      return compressed.size < file.size ? compressed : file;
    }
    /** 识图前压缩图片：最长边不超过 maxSide 像素、JPEG 编码，减少请求体积与识别耗时。 */
    async function prepareVisionImage(file, maxSide = 1280, quality = 0.85) {
      if (typeof file.type !== 'string' || !file.type.startsWith('image/')) return file;
      if (typeof document === 'undefined' || typeof document.createElement !== 'function') return file;
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error ?? new Error('read file failed'));
        reader.readAsDataURL(file);
      });
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('decode image failed'));
        img.src = dataUrl;
      });
      const naturalWidth = image.naturalWidth || image.width;
      const naturalHeight = image.naturalHeight || image.height;
      if (!(naturalWidth > 0) || !(naturalHeight > 0)) return file;
      const scale = Math.min(1, maxSide / Math.max(naturalWidth, naturalHeight));
      const width = Math.max(1, Math.round(naturalWidth * scale));
      const height = Math.max(1, Math.round(naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0, width, height);
      if (typeof canvas.toBlob !== 'function') return file;
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(value => {
          if (value !== null) resolve(value);
          else reject(new Error('encode image failed'));
        }, 'image/jpeg', quality);
      });
      return new File([blob], 'vision.jpg', { type: 'image/jpeg' });
    }
    function fileToBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result ?? '');
          const idx = result.indexOf(',');
          resolve(idx >= 0 ? result.slice(idx + 1) : result);
        };
        reader.onerror = () => reject(reader.error ?? new Error('read file failed'));
        reader.readAsDataURL(file);
      });
    }
    /** 带退避重试的识图请求（应对 429 限流）。 */
    async function fetchWithRetry(url, options, retries = 2, delayMs = 8000) {
      let lastError;
      for (let attempt = 0; attempt <= retries; attempt += 1) {
        try {
          return await responseJson(await fetch(url, options));
        } catch (cause) {
          lastError = cause;
          const message = String(cause?.message ?? cause);
          const rateLimited = /429|rate limit|too many|insufficient|balance|quota/i.test(message);
          if (!rateLimited || attempt === retries) break;
          await new Promise(resolve => setTimeout(resolve, delayMs * (attempt + 1)));
        }
      }
      throw lastError;
    }
    /** 识别错误分类：把底层错误映射为用户可读的错误类型与排查建议。 */
    function classifyVisionError(cause) {
      const message = String(cause?.message ?? cause ?? '');
      const has = pattern => pattern.test(message);
      if (has(/超时|timeout/i)) return { type: 'timeout', label: '请求超时', hint: '可切换快速摘要模式，或稍后重试' };
      if (has(/429|rate limit|too many|insufficient|balance|quota/i)) return { type: 'limit', label: 'API 限流或配额', hint: '请稍后重试，或检查识图 API 账户余额/速率限制' };
      if (has(/图片过大|超过 20MB|too large|MAX_IMAGE/i)) return { type: 'image-too-large', label: '图片过大', hint: '请使用区域截图截取更小的范围' };
      if (has(/模糊|不清晰|看不清|无法辨认|blurred|unclear|low quality/i)) return { type: 'image-quality', label: '图片模糊', hint: '请重新截取更清晰的图片' };
      if (has(/decode image failed|图片数据无效|图片内容为空|图片为空|无法读取|decode failed/i)) return { type: 'image', label: '图片无法解析', hint: '图片可能已损坏或格式不受支持' };
      if (has(/识图结果为空/i)) return { type: 'empty', label: '识别结果为空', hint: '请检查识图模型配置或换一张图重试' };
      if (has(/fetch failed|ECONN|ENOTFOUND|EAI_AGAIN|Failed to fetch|网络/i)) return { type: 'network', label: '网络错误', hint: '请检查本机网络与识图 API 的连通性' };
      if (has(/HTTP 5\d\d|Internal Server Error|服务端/i)) return { type: 'server', label: '服务端错误', hint: '请稍后重试' };
      if (has(/HTTP 4\d\d|未安装|vision 服务|apiBase|apiKey|model|401|403|404/i)) return { type: 'config', label: '配置或模型错误', hint: '请检查外挂识图模型配置（地址/密钥/模型名）' };
      return { type: 'unknown', label: '未知错误', hint: '请把完整错误信息反馈给开发者' };
    }
    function formatVisionError(cause) {
      const classified = classifyVisionError(cause);
      const detail = String(cause?.message ?? cause ?? '').trim() || '无详细信息';
      return `识图失败（${classified.label}）：${detail}（${classified.hint}）`;
    }
    /** 调用外挂识图模型识别图片（按当前模式完整转录/快速摘要，单次请求 + 限流自动重试）。onProgress(label, pct, slow)。 */
    async function recognizeImageFile(file, prompt, onProgress = () => {}, signal) {
      const resolvedPrompt = prompt ?? (recognitionMode === 'quick' ? VISION_QUICK_PROMPT : SCREENSHOT_VISION_PROMPT);
      onProgress('读取图片', 6, false);
      const visionFile = await prepareVisionImage(file);
      onProgress('压缩图片', 32, false);
      const visionBase64 = await fileToBase64(visionFile);
      onProgress('发送识别请求', 48, false);
      onProgress('等待模型完整转录…', 92, true);
      const value = await fetchWithRetry(VISION_API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          imageBase64: visionBase64,
          mimeType: visionFile.type || 'image/jpeg',
          prompt: resolvedPrompt,
        }),
        signal,
      });
      onProgress('识别完成', 100, false);
      const text = typeof value.text === 'string' ? value.text.trim() : '';
      if (text === '') throw new Error('识图结果为空，请检查外挂识图模型配置');
      if (text.length < 120 && /模糊|不清晰|看不清|无法辨认|blurred|unclear|low quality/i.test(text)) {
        throw new Error('图片可能模糊或无法辨认，请重新截取更清晰的图片');
      }
      return text;
    }
    /** 从 data URL / 同源接口地址读取图片为 File（供 Markdown 内联图片识图使用）。 */
    async function fileFromSrc(src, fallbackName = 'image.png') {
      if (typeof src !== 'string' || src === '') throw new Error('图片地址为空');
      if (src.startsWith('data:')) {
        const comma = src.indexOf(',');
        if (comma < 0) throw new Error('图片数据无效');
        const head = src.slice(5, comma);
        const mime = (head.match(/^([^;]+)/) || [])[1] || 'image/png';
        const bytes = Uint8Array.from(atob(src.slice(comma + 1)), ch => ch.charCodeAt(0));
        return new File([bytes], fallbackName, { type: mime });
      }
      if (src.startsWith('/') || /^https?:\/\//i.test(src)) {
        const response = await fetch(src);
        if (!response.ok) throw new Error(`图片加载失败：HTTP ${response.status}`);
        const blob = await response.blob();
        return new File([blob], fallbackName, { type: blob.type || 'image/png' });
      }
      throw new Error('无法读取该图片');
    }
    /** 文件盒刷新钩子：识别生成的文本文件入库后触发列表刷新。 */
    const boxRefreshHooks = new Set();
    function registerBoxRefresh(hook) {
      boxRefreshHooks.clear();
      boxRefreshHooks.add(hook);
    }
    async function notifyBoxSaved() {
      await Promise.all([...boxRefreshHooks].map(hook => Promise.resolve(hook()).catch(() => {})));
    }
    /** 生成指向被识别图片的 Markdown 文本文件（存入文件盒）。 */
    function visionTextFile(imageName, text) {
      const base = String(imageName).replace(/\.[a-z0-9]+$/i, '') || 'image';
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19).replace('T', '-');
      const content = [
        '# 图片识别结果',
        '',
        `- 图片：${imageName}`,
        `- 识别时间：${new Date().toISOString()}`,
        '',
        text,
        '',
      ].join('\n');
      return new File([content], `${base}.识别-${stamp}.md`, { type: 'text/markdown' });
    }
    async function boxList() {
      let store;
      try { store = await boxTransaction('readonly'); } catch { return []; }
      return new Promise((resolve, reject) => {
        const request = store.getAll();
        request.onsuccess = () => resolve(request.result ?? []);
        request.onerror = () => reject(request.error);
      });
    }
    async function boxDelete(idValue) {
      const store = await boxTransaction('readwrite');
      await new Promise((resolve, reject) => {
        const request = store.delete(idValue);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    }
    async function boxClear() {
      const store = await boxTransaction('readwrite');
      await new Promise((resolve, reject) => {
        const request = store.clear();
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    }
    function boxFile(record) {
      return new File([record.blob], record.name, { type: record.type ?? '', lastModified: record.lastModified });
    }

    function showPasteNotice(onConfirm, onCancel) {
      const overlay = document.createElement('div');
      overlay.className = 'dshca-notice-overlay';
      const card = document.createElement('div');
      card.className = 'dshca-notice';
      card.setAttribute('role', 'dialog');
      card.setAttribute('aria-modal', 'true');
      card.setAttribute('aria-label', '粘贴文件提示');
      const title = document.createElement('div');
      title.className = 'dshca-notice-title';
      title.textContent = '粘贴文件提示';
      const copy = document.createElement('div');
      copy.className = 'dshca-notice-copy';
      copy.textContent = '你粘贴了图片或文件。DSH Paste Input 会把它们复制到当前会话工作区的临时附件目录（.dsh/tmp/attachments/），并在发送时随消息一起交给模型。';
      const label = document.createElement('label');
      label.className = 'dshca-notice-check';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = true;
      label.appendChild(checkbox);
      label.appendChild(document.createTextNode(' 我已了解，不再提示'));
      const actions = document.createElement('div');
      actions.className = 'dshca-notice-actions';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'dshca-notice-cancel';
      cancel.textContent = '取消';
      const ok = document.createElement('button');
      ok.type = 'button';
      ok.className = 'dshca-notice-ok';
      ok.textContent = '确定';
      actions.appendChild(cancel);
      actions.appendChild(ok);
      card.appendChild(title);
      card.appendChild(copy);
      card.appendChild(label);
      card.appendChild(actions);
      overlay.appendChild(card);
      document.body.appendChild(overlay);
      ok.addEventListener('click', () => {
        try { if (checkbox.checked) localStorage.setItem(NOTICE_KEY, '1'); } catch { /* storage unavailable */ }
        noticeDismissed = noticeDismissed || checkbox.checked;
        overlay.remove();
        onConfirm();
      });
      cancel.addEventListener('click', () => { overlay.remove(); onCancel?.(); });
      overlay.addEventListener('click', event => { if (event.target === overlay) { overlay.remove(); onCancel?.(); } });
    }

    function Paperclip() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M5.2 8.6 9.8 4a2.1 2.1 0 1 1 3 3l-5.9 5.9a3.4 3.4 0 0 1-4.8-4.8l6-6',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }));
    }

    function AttachButton(props) {
      const [open, setOpen] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [message, setMessage] = React.useState('');
      const locked = props.input.phase !== 'plain';

      const accept = React.useCallback(async (itemsOrPromise) => {
        setBusy(true);
        setMessage('');
        try {
          const items = await itemsOrPromise;
          await props.add(items);
          setOpen(false);
        } catch (cause) {
          setMessage(cause instanceof Error ? cause.message : String(cause));
        } finally {
          setBusy(false);
        }
      }, [props.add]);

      return h('div', { className: 'dshca-wrap' },
        h('button', {
          type: 'button',
          className: 'dshca-button',
          title: message || 'Attach files or a folder',
          'aria-label': message || 'Attach files or a folder',
          'aria-expanded': open,
          disabled: locked || busy,
          onClick: () => setOpen(value => !value),
        }, h(Paperclip)),
        open && h('div', { className: 'dshca-menu', role: 'menu' },
          h('button', {
            type: 'button',
            role: 'menuitem',
            onClick: () => pick('files', items => void accept(items), cause => setMessage(String(cause))),
          }, 'Choose files'),
          h('button', {
            type: 'button',
            role: 'menuitem',
            onClick: () => pick('folder', items => void accept(items), cause => setMessage(String(cause))),
          }, 'Choose folder')));
    }

    function CameraIcon() {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', {
          d: 'M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
        h('circle', { cx: 12, cy: 13.5, r: 3.2, stroke: 'currentColor', strokeWidth: 1.6 }));
    }

    function CaretIcon() {
      return h('svg', { width: 10, height: 10, viewBox: '0 0 10 10', 'aria-hidden': true },
        h('path', {
          d: 'M1 3l4 4 4-4',
          stroke: 'currentColor',
          strokeWidth: 1.4,
          fill: 'none',
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }));
    }

    function WindowPicker(props) {
      const data = props.windows;
      const [thumbs, setThumbs] = React.useState(null);
      const themeBg = themeColor('--dsw-alias-bg-layer-2', '#151517');
      const themeFg = themeColor('--dsw-alias-label-primary', '#e8e8e8');
      const themeOverlay = themeColor('--dsw-alias-bg-overlay', 'rgba(0, 0, 0, 0.62)');
      React.useEffect(() => {
        if (data === 'loading') return;
        let cancelled = false;
        const image = new Image();
        image.onload = () => {
          if (cancelled) return;
          const next = {};
          for (const item of data.list) {
            try {
              if (!(item.width > 0) || !(item.height > 0)) continue;
              const thumbWidth = 120;
              const thumbHeight = Math.max(1, Math.round(item.height * thumbWidth / item.width));
              const canvas = document.createElement('canvas');
              canvas.width = thumbWidth;
              canvas.height = thumbHeight;
              const context = canvas.getContext('2d');
              context.drawImage(image, item.x, item.y, item.width, item.height, 0, 0, thumbWidth, thumbHeight);
              next[item.handle] = canvas.toDataURL('image/png');
            } catch {
              // skip this window thumbnail
            }
          }
          setThumbs(next);
        };
        image.src = `data:image/png;base64,${data.screen}`;
        return () => { cancelled = true; };
      }, [data]);

      return h('div', {
        className: 'dshdp-overlay',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': '选择要截图的窗口',
        onClick: () => props.onClose(),
        style: { background: themeOverlay },
      },
      h('div', { className: 'dshdp-card dshdp-win-card', onClick: event => event.stopPropagation(), style: { background: themeBg, color: themeFg } },
          h('div', { className: 'dshdp-head' },
            h('div', { className: 'dshdp-head-title' }, '选择要截图的窗口'),
            h('button', { type: 'button', className: 'dshdp-btn', onClick: () => props.onClose() }, '关闭')),
        data === 'loading'
          ? h('div', { className: 'dshdp-box-empty' }, '正在读取窗口列表…')
          : data.list.length === 0
            ? h('div', { className: 'dshdp-box-empty' }, '没有可用的窗口（非 Windows 平台将使用交互式窗口选择）')
            : h('div', { className: 'dshdp-win-list' }, ...data.list.map(item => h('button', {
              type: 'button',
              key: item.handle,
              className: 'dshdp-win-item',
              onClick: () => props.onPick(item),
            },
            h('span', { className: 'dshdp-win-thumb' },
              thumbs?.[item.handle] !== undefined
                ? h('img', { src: thumbs[item.handle], alt: '' })
                : h('span', null, '…')),
            h('span', { className: 'dshdp-win-title' }, item.title),
            h('span', { className: 'dshdp-win-size' }, `${item.width}×${item.height}`))))));
    }

    function ScreenshotButton(props) {
      const [menuOpen, setMenuOpen] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [message, setMessage] = React.useState('');
      const [windows, setWindows] = React.useState(null);
      const [preview, setPreview] = React.useState(null);
      const [recElapsed, setRecElapsed] = React.useState(0);
      const [closingConfirm, setClosingConfirm] = React.useState(false);
      const abortRef = React.useRef(null);
      useRevision();
      const mode = getRecognitionMode();
      const themeBg = themeColor('--dsw-alias-bg-layer-2', '#151517');
      const themeFg = themeColor('--dsw-alias-label-primary', '#e8e8e8');
      const themeOverlay = themeColor('--dsw-alias-bg-overlay', 'rgba(0, 0, 0, 0.62)');
      const locked = props.input.phase !== 'plain';

      const switchMode = React.useCallback(next => {
        setRecognitionMode(next);
        showToast(`识别模式已切换为：${next === 'quick' ? '快速摘要' : '完整转录'}`);
      }, []);

      React.useEffect(() => {
        if (preview?.status !== 'recognizing') return undefined;
        const timer = setInterval(() => setRecElapsed(seconds => seconds + 1), 1000);
        return () => clearInterval(timer);
      }, [preview?.status]);

      const fail = cause => {
        const text = cause instanceof Error ? cause.message : String(cause);
        setMessage(text);
        showToast(`截图失败：${text}`);
      };

      const recognizeAndInsert = React.useCallback(async shot => {
        setRecElapsed(0);
        setClosingConfirm(false);
        const controller = new AbortController();
        abortRef.current = controller;
        setPreview({ image: `data:image/png;base64,${shot.base64}`, shot, status: 'recognizing', text: '', error: '', savedFile: null, progress: { label: '读取图片', pct: 10 } });
        try {
          const rawBytes = Uint8Array.from(atob(shot.base64), ch => ch.charCodeAt(0));
          const rawFile = new File([rawBytes], shot.name, { type: shot.mime || 'image/png' });
          const text = await recognizeImageFile(rawFile, undefined, (label, pct) => {
            setPreview(prev => prev === null ? prev : { ...prev, progress: { label, pct } });
          }, controller.signal);
          const textFile = visionTextFile(shot.name, text);
          let savedFile = null;
          try {
            await boxSave(textFile);
            if (typeof props.refreshBox === 'function') await props.refreshBox();
            savedFile = textFile.name;
            showToast(`识别完成，文本文件已存入文件盒：${textFile.name}`);
          } catch (cause) {
            showToast(`识别完成，但文本文件存入文件盒失败：${cause instanceof Error ? cause.message : String(cause)}`);
          }
          setClosingConfirm(false);
          setPreview(prev => prev === null ? prev : { ...prev, status: 'done', text, error: '', savedFile, progress: null });
        } catch (cause) {
          const aborted = cause?.name === 'AbortError' || /abort|中断|用户取消/i.test(String(cause?.message ?? ''));
          if (!aborted) {
            const detail = formatVisionError(cause);
            setPreview(prev => prev === null ? prev : { ...prev, status: 'error', error: detail });
            showToast(detail);
          }
          setClosingConfirm(false);
        } finally {
          if (abortRef.current === controller) abortRef.current = null;
        }
      }, [props.refreshBox]);

      const abortRecognition = () => {
        abortRef.current?.abort();
        abortRef.current = null;
      };
      const closePreview = () => {
        if (preview?.status === 'recognizing') {
          setClosingConfirm(true);
          return;
        }
        setPreview(null);
      };

      const capture = React.useCallback(async (mode, handle) => {
        if (busy || locked) return;
        setBusy(true);
        setMessage('');
        setMenuOpen(false);
        try {
          if (mode === 'region') showToast('请在桌面上拖动选择截图区域，Esc 取消');
          const query = handle === undefined || handle === ''
            ? `mode=${encodeURIComponent(mode)}`
            : `mode=${encodeURIComponent(mode)}&handle=${encodeURIComponent(handle)}`;
          const value = await responseJson(await fetch(`${API}/screenshot?${query}`, { method: 'GET' }));
          const shot = value.screenshot;
          const bytes = Uint8Array.from(atob(shot.base64), ch => ch.charCodeAt(0));
          const file = new File([bytes], shot.name, { type: shot.mime || 'image/png' });
          try {
            const boxFile = await compressImageForBox(file);
            await boxSave(boxFile);
            if (typeof props.refreshBox === 'function') await props.refreshBox();
            const original = humanBytes(shot.size);
            const stored = boxFile === file ? original : humanBytes(boxFile.size);
            showToast(original === stored
              ? `已截屏（${original}），已存入文件盒`
              : `已截屏（${original}），压缩至 ${stored} 存入文件盒`);
          } catch (cause) {
            const detail = cause instanceof Error ? cause.message : String(cause);
            showToast(`已截屏（${humanBytes(shot.size)}），存入文件盒失败：${detail}（截图较大时可清理文件盒释放空间）`);
          }
          await recognizeAndInsert(shot);
        } catch (cause) {
          fail(cause);
        } finally {
          setBusy(false);
        }
      }, [busy, locked, props.refreshBox, recognizeAndInsert]);

      const openWindowList = React.useCallback(async () => {
        if (busy || locked) return;
        setMenuOpen(false);
        setWindows('loading');
        setBusy(true);
        setMessage('');
        try {
          const [listValue, screenValue] = await Promise.all([
            responseJson(await fetch(`${API}/screenshot?mode=window`, { method: 'GET' })),
            responseJson(await fetch(`${API}/screenshot?mode=full`, { method: 'GET' })),
          ]);
          setWindows({ list: listValue.windows ?? [], screen: screenValue.screenshot.base64 });
        } catch (cause) {
          setWindows(null);
          fail(cause);
        } finally {
          setBusy(false);
        }
      }, [busy, locked]);

      return h('div', { className: 'dshca-wrap dshca-split' },
        h('button', {
          type: 'button',
          className: 'dshca-button',
          title: message || '桌面全屏截图（识别后插入文本）',
          'aria-label': message || '桌面全屏截图（识别后插入文本）',
          disabled: locked || busy,
          onClick: () => { void capture('full'); },
        }, h(CameraIcon)),
        h('button', {
          type: 'button',
          className: 'dshca-button',
          title: '截图模式：区域框选 / 窗口选择',
          'aria-label': '截图模式：区域框选 / 窗口选择',
          'aria-expanded': menuOpen,
          disabled: locked || busy,
          onClick: () => setMenuOpen(value => !value),
        }, h(CaretIcon)),
        menuOpen && h('div', { className: 'dshca-menu', role: 'menu' },
          h('button', { type: 'button', role: 'menuitem', onClick: () => { void capture('region'); } }, '区域截图'),
          h('button', { type: 'button', role: 'menuitem', onClick: () => { void openWindowList(); } }, '窗口截图'),
          h('button', { type: 'button', role: 'menuitem', onClick: () => { void switchMode('full'); } }, `${mode === 'full' ? '✓ ' : ''}识别模式：完整转录`),
          h('button', { type: 'button', role: 'menuitem', onClick: () => { void switchMode('quick'); } }, `${mode === 'quick' ? '✓ ' : ''}识别模式：快速摘要`)),
        windows !== null && h(WindowPicker, {
          windows,
          onPick: item => { setWindows(null); void capture('window', item.handle); },
          onClose: () => setWindows(null),
        }),
        preview !== null && h('div', {
          className: 'dshdp-overlay',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': '截图预览与外挂识图',
          onClick: () => closePreview(),
          style: { background: themeOverlay },
        },
        h('div', {
          className: 'dshdp-card dshdp-win-card',
          onClick: event => event.stopPropagation(),
          style: { background: themeBg, color: themeFg },
        },
          h('div', { className: 'dshdp-head' },
            h('div', { className: 'dshdp-head-title' }, '截图预览 · 外挂识图'),
            h('button', { type: 'button', className: 'dshdp-btn', onClick: () => closePreview() }, '关闭')),
        h('div', { className: 'dshdp-shot-body' },
          h('div', { className: 'dshdp-shot-image' },
            h('img', {
              src: preview.image,
              alt: '截图预览',
              onClick: () => openImageViewer(preview.image, '截图预览', { fileName: preview.shot?.name ?? '截图预览.png' }),
            })),
          h('div', { className: 'dshdp-shot-text' },
            preview.status === 'recognizing'
              ? h('div', { className: 'dshdp-shot-rec' },
                  h('div', { className: 'dshdp-shot-rec-label' },
                    `${preview.progress?.label ?? '正在调用外挂识图模型…'}${preview.progress && preview.progress.pct < 100 ? ` ${Math.min(99, Math.round(preview.progress.pct))}%` : ''}${preview.progress && preview.progress.pct >= 90 && preview.progress.pct < 100 ? ` 已用时 ${recElapsed}s` : ''}`),
                  h('div', { className: 'dshdp-rec-bar' },
                    h('div', {
                      className: 'dshdp-rec-bar-fill' + (preview.progress && preview.progress.pct < 100 ? ' pulse' : ''),
                      style: { width: `${Math.max(4, Math.min(100, preview.progress?.pct ?? 10))}%` },
                    })))
              : preview.status === 'error'
                ? h('div', { className: 'dshdp-shot-error' }, `识图失败：${preview.error}`)
                : preview.text)),
        h('div', { className: 'dshdp-foot' },
          h('span', { className: 'dshdp-box-hint' },
            preview.status === 'done'
              ? (preview.savedFile !== null ? `已生成文本文件存入文件盒：${preview.savedFile}` : '识别完成')
              : ''),
          h('button', {
            type: 'button',
            className: 'dshdp-btn',
            onClick: () => { void switchMode(mode === 'full' ? 'quick' : 'full'); },
          }, `模式：${mode === 'full' ? '完整转录' : '快速摘要'}（点击切换）`),
          preview.status !== 'recognizing' && h('button', {
            type: 'button',
            className: 'dshdp-btn',
            onClick: () => { void recognizeAndInsert(preview.shot); },
          }, '重新识别'),
          h('button', {
            type: 'button',
            className: 'dshdp-btn',
            onClick: () => closePreview(),
          }, '关闭')),
        closingConfirm && h('div', { className: 'dshdp-close-confirm', style: { background: themeBg, color: themeFg } },
          h('div', { className: 'dshdp-close-confirm-text' }, '图片识别正在进行，关闭将中断识别。'),
          h('div', { className: 'dshdp-close-confirm-actions' },
            h('button', { type: 'button', className: 'dshdp-btn', onClick: () => { setClosingConfirm(false); setPreview(null); } }, '后台识别'),
            h('button', { type: 'button', className: 'dshdp-btn', onClick: () => { setClosingConfirm(false); abortRecognition(); setPreview(null); } }, '中断识别'),
            h('button', { type: 'button', className: 'dshdp-btn', onClick: () => setClosingConfirm(false) }, '继续识别'))))));
    }

    function AttachmentChips(props, className) {
      const occurrences = props.input.occurrences.filter(item => item.source === SOURCE);
      if (occurrences.length === 0) return null;
      return h('div', { className }, ...occurrences.map(occurrence => {
        const record = records.get(occurrence.ref);
        const status = record?.status ?? 'missing';
        const meta = status === 'uploading'
          ? `${record.uploaded}/${record.items.length}`
          : status === 'uploaded' ? 'copied' : record === undefined ? 'unavailable' : humanBytes(record.total);
        return h('div', { className: 'dshca-chip', 'data-status': status, key: occurrence.occurrenceId },
          h('span', { className: 'dshca-chip-icon', 'aria-hidden': true }, h(Paperclip)),
          h('span', { className: 'dshca-name', title: record?.label ?? occurrence.label }, record?.label ?? occurrence.label),
          h('span', { className: status === 'error' ? 'dshca-error' : 'dshca-meta', title: record?.error },
            status === 'error' ? record.error : meta),
          h('button', {
            type: 'button',
            className: 'dshca-remove',
            'aria-label': `Remove ${record?.label ?? occurrence.label}`,
            disabled: props.input.phase !== 'plain',
            onClick: () => props.remove(occurrence),
          }, '×'));
      }));
    }

    function AttachmentDock(props) {
      useRevision();
      return AttachmentChips(props, 'dshca-dock');
    }

    function FileBoxDock(props) {
      useRevision();
      const [open, setOpen] = React.useState(false);
      const mode = getRecognitionMode();
      const toggleMode = () => {
        const next = mode === 'full' ? 'quick' : 'full';
        setRecognitionMode(next);
        showToast(`识别模式已切换为：${next === 'quick' ? '快速摘要' : '完整转录'}`);
      };
      const items = [...props.boxItems.values()].sort((a, b) => (b.savedAt ?? '').localeCompare(a.savedAt ?? ''));
      return h('div', { className: 'dshdp-box' },
        h('button', {
          type: 'button',
          className: 'dshdp-box-toggle',
          'aria-expanded': open,
          onClick: () => setOpen(value => !value),
        }, '📁 文件盒', h('span', { className: 'dshdp-box-count' }, String(items.length)), open ? ' ▾' : ' ▸'),
        open && h('div', { className: 'dshdp-box-panel' },
          items.length === 0
            ? h('div', { className: 'dshdp-box-empty' }, '暂无文件。拖入文件后在预览面板点「存入文件盒」，即可随时点开预览。')
            : h('div', { className: 'dshdp-box-grid' }, ...items.map(record => {
              const thumb = props.boxThumbs.get(record.id);
              return h('div', {
                key: record.id,
                className: 'dshdp-box-card',
                title: record.name,
                onClick: () => props.onPreview(record),
              },
                h('div', { className: 'dshdp-box-thumb' },
                  thumb !== undefined
                    ? h('img', { src: thumb, alt: record.name })
                    : h('span', null, '📄')),
                h('div', { className: 'dshdp-box-card-name' }, record.name),
                h('div', { className: 'dshdp-box-card-size' }, humanBytes(record.size ?? 0)),
                fileKind(boxFile(record)) === 'image' && h('button', {
                  type: 'button',
                  className: 'dshdp-box-card-rec',
                  'aria-label': '识别图片 ' + record.name,
                  onClick: event => {
                    event.stopPropagation();
                    props.onRecognize(record);
                  },
                }, '识别'),
                h('button', {
                  type: 'button',
                  className: 'dshdp-box-card-del',
                  'aria-label': '删除 ' + record.name,
                  onClick: event => {
                    event.stopPropagation();
                    props.onDelete(record.id);
                  },
                }, '✕'));
            })),
          h('div', { className: 'dshdp-box-actions' },
            h('span', { className: 'dshdp-box-hint' }, items.length === 0 ? '拖入文件即可开始' : '点击卡片预览，也可发送给 AI'),
            h('button', { type: 'button', className: 'dshdp-box-mode', onClick: toggleMode }, `识别：${mode === 'full' ? '完整' : '摘要'}`),
            h('button', { type: 'button', className: 'dshdp-box-clear', onClick: () => props.onClear() }, '清空'))));
    }

    function attachmentCopy() {
      const zh = typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('zh');
      return zh ? {
        nav: '多媒体输入',
        title: '多媒体输入与文件管理',
        copy: '附件只在发送时复制到当前会话工作区；从输入框删除的附件不会上传。空间统计仅在打开本页或手动刷新时执行。',
        sends: '已发送批次',
        files: '文件',
        size: '占用空间',
        refresh: '刷新统计',
        currentScope: '当前会话',
        workspaceScope: usage => `当前工作区 · ${usage.sessionDirectories} 个有附件的会话`,
        cleanCurrent: '清理当前会话附件',
        cleanWorkspace: '清理当前工作区全部会话附件',
        confirmCurrent: '将只删除当前会话中由 DSH Paste Input 创建的临时附件。请再次点击确认。',
        confirmWorkspace: '将删除当前工作区所有会话由 DSH Paste Input 创建的临时附件；不会影响其他工作区。请再次点击确认。',
        confirmCurrentButton: '再次点击：清理当前会话',
        confirmWorkspaceButton: '再次点击：清理当前工作区',
        cancel: '取消',
        noSession: '请先打开一个会话。',
        loading: '正在读取当前会话附件…',
        cleanedCurrent: result => `已清理当前会话 ${result.deletedFiles} 个文件（${humanBytes(result.deletedBytes)}）。`,
        cleanedWorkspace: result => `已清理当前工作区 ${result.deletedSessionDirectories} 个会话目录、${result.deletedFiles} 个文件（${humanBytes(result.deletedBytes)}）。`,
      } : {
        nav: 'Multimedia input',
        title: 'Multimedia input & file management',
        copy: 'Attachments are copied into the active workspace only when you send. Removing one from the composer cancels it. Usage is read only when this page opens or you refresh it.',
        sends: 'Sent batches',
        files: 'Files',
        size: 'Disk usage',
        refresh: 'Refresh usage',
        currentScope: 'Active session',
        workspaceScope: usage => `Active workspace · ${usage.sessionDirectories} sessions with attachments`,
        cleanCurrent: 'Clean active session',
        cleanWorkspace: 'Clean every session in this workspace',
        confirmCurrent: 'Only temporary attachments created by DSH Paste Input in the active session will be deleted. Click again to confirm.',
        confirmWorkspace: 'Temporary attachments created by DSH Paste Input in every session in this workspace will be deleted. Other workspaces are not affected. Click again to confirm.',
        confirmCurrentButton: 'Confirm: clean active session',
        confirmWorkspaceButton: 'Confirm: clean workspace',
        cancel: 'Cancel',
        noSession: 'Open a session first.',
        loading: 'Reading attachments for the active session…',
        cleanedCurrent: result => `Removed ${result.deletedFiles} files from the active session (${humanBytes(result.deletedBytes)}).`,
        cleanedWorkspace: result => `Removed ${result.deletedFiles} files from ${result.deletedSessionDirectories} session directories in this workspace (${humanBytes(result.deletedBytes)}).`,
      };
    }

    async function sessionRequest(path, sessionId, signal) {
      return responseJson(await fetch(`${API}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId }),
        signal,
      }));
    }

    function AttachmentSettings(props) {
      const copy = attachmentCopy();
      const list = React.useSyncExternalStore(
        listener => props.sessions.list.subscribe(listener),
        () => props.sessions.list.getSnapshot(),
        () => props.sessions.list.getSnapshot(),
      );
      const sessionId = list.current;
      const [usage, setUsage] = React.useState({ sends: 0, files: 0, bytes: 0 });
      const [workspaceUsage, setWorkspaceUsage] = React.useState({ sessionDirectories: 0, sends: 0, files: 0, bytes: 0 });
      const [status, setStatus] = React.useState(sessionId === undefined ? copy.noSession : copy.loading);
      const [busy, setBusy] = React.useState(false);
      const [confirming, setConfirming] = React.useState(null);

      const load = React.useCallback(async (signal) => {
        if (sessionId === undefined) {
          setUsage({ sends: 0, files: 0, bytes: 0 });
          setWorkspaceUsage({ sessionDirectories: 0, sends: 0, files: 0, bytes: 0 });
          setStatus(copy.noSession);
          return;
        }
        setBusy(true);
        setStatus(copy.loading);
        try {
          const [next, workspace] = await Promise.all([
            sessionRequest('/usage/session', sessionId, signal),
            sessionRequest('/usage/workspace', sessionId, signal),
          ]);
          setUsage({ sends: next.sends, files: next.files, bytes: next.bytes });
          setWorkspaceUsage({
            sessionDirectories: workspace.sessionDirectories,
            sends: workspace.sends,
            files: workspace.files,
            bytes: workspace.bytes,
          });
          setStatus('');
        } catch (cause) {
          if (cause?.name !== 'AbortError') setStatus(cause instanceof Error ? cause.message : String(cause));
        } finally {
          if (!signal?.aborted) setBusy(false);
        }
      }, [sessionId]);

      React.useEffect(() => {
        const controller = new AbortController();
        void load(controller.signal);
        return () => controller.abort();
      }, [load]);

      const clean = async (scope) => {
        if (sessionId === undefined) return;
        if (confirming !== scope) {
          setConfirming(scope);
          setStatus(scope === 'session' ? copy.confirmCurrent : copy.confirmWorkspace);
          return;
        }
        setConfirming(null);
        setBusy(true);
        setStatus('');
        try {
          const result = await sessionRequest(`/cleanup/${scope}`, sessionId);
          if (scope === 'workspace') {
            setUsage({ sends: 0, files: 0, bytes: 0 });
            setWorkspaceUsage({ sessionDirectories: 0, sends: 0, files: 0, bytes: 0 });
            setStatus(copy.cleanedWorkspace(result));
          } else {
            setUsage({ sends: 0, files: 0, bytes: 0 });
            setWorkspaceUsage(current => ({
              sessionDirectories: Math.max(0, current.sessionDirectories - 1),
              sends: Math.max(0, current.sends - result.deletedSends),
              files: Math.max(0, current.files - result.deletedFiles),
              bytes: Math.max(0, current.bytes - result.deletedBytes),
            }));
            setStatus(copy.cleanedCurrent(result));
          }
        } catch (cause) {
          setStatus(cause instanceof Error ? cause.message : String(cause));
        } finally {
          setBusy(false);
        }
      };

      return h('div', { className: 'dshca-settings' },
        h('div', { className: 'dshca-settings-head' },
          h('div', { className: 'dshca-settings-title' }, copy.title),
          h('div', { className: 'dshca-settings-copy' }, copy.copy)),
        h('div', { className: 'dshca-settings-scope' }, h('span', null, copy.currentScope)),
        h('div', { className: 'dshca-settings-card' },
          h('div', { className: 'dshca-stat' }, h('strong', null, String(usage.sends)), h('span', null, copy.sends)),
          h('div', { className: 'dshca-stat' }, h('strong', null, String(usage.files)), h('span', null, copy.files)),
          h('div', { className: 'dshca-stat' }, h('strong', null, humanBytes(usage.bytes)), h('span', null, copy.size))),
        h('div', { className: 'dshca-settings-actions' },
          h('button', {
            type: 'button',
            className: 'dshca-settings-action',
            disabled: busy || sessionId === undefined,
            onClick: () => void load(),
          }, copy.refresh),
          h('button', {
            type: 'button',
            className: 'dshca-settings-action',
            'data-danger': true,
            disabled: busy || sessionId === undefined || usage.sends === 0,
            onClick: () => void clean('session'),
          }, confirming === 'session' ? copy.confirmCurrentButton : copy.cleanCurrent),
          h('button', {
            type: 'button',
            className: 'dshca-settings-action',
            'data-danger': true,
            disabled: busy || sessionId === undefined || workspaceUsage.sends === 0,
            onClick: () => void clean('workspace'),
          }, confirming === 'workspace' ? copy.confirmWorkspaceButton : copy.cleanWorkspace),
          confirming !== null && h('button', {
            type: 'button',
            className: 'dshca-settings-action',
            disabled: busy,
            onClick: () => {
              setConfirming(null);
              setStatus('');
            },
          }, copy.cancel)),
        h('div', { className: 'dshca-settings-status' }, copy.workspaceScope(workspaceUsage), ' · ', humanBytes(workspaceUsage.bytes)),
        status && h('div', { className: 'dshca-settings-status', role: 'status' }, status));
    }

        // ── bubble-side attachment folding: hide the raw path block in user
    // bubbles and render attachment chips in its place (DOM projection; the
    // original text stays in the DOM for copy/logs, React re-renders are
    // re-folded by the observer).
    function parseAttachmentBlock(text) {
      const startMarker = '==== DSH_PASTE_INPUT_V1 ====';
      const endMarker = '==== END DSH_PASTE_INPUT ====';
      const lines = text.split('\n');
      // Marker format only: legacy unmarked history is intentionally not
      // folded. Prefix matching: user words typed right after the attachment
      // chip can land on the same line as the end marker.
      const startIdx = lines.findIndex(line => line.trim().startsWith(startMarker));
      const endIdx = startIdx !== -1 ? lines.findIndex((line, i) => i > startIdx && line.trim().startsWith(endMarker)) : -1;
      if (startIdx === -1 || endIdx === -1) return null;
      const startMatch = /^(==== DSH_PASTE_INPUT_V1 ====)/.exec(lines[startIdx].trim());
      const endMatch = /^(==== END DSH_PASTE_INPUT ====)/.exec(lines[endIdx].trim());
      if (startMatch === null || endMatch === null) return null;
      const root = lines[startIdx + 1].trim();
      if (root === '') return null;
      // Line start offsets, to slice the exact attachment block out of the
      // bubble text while keeping the user's own words around it.
      const lineStarts = [0];
      for (let i = 0; i < text.length; i += 1) {
        if (text.charCodeAt(i) === 10) lineStarts.push(i + 1);
      }
      let manifest = '';
      const manifestLine = lines[startIdx + 4];
      if (typeof manifestLine === 'string' && manifestLine.startsWith('Manifest: ')) {
        manifest = manifestLine.slice('Manifest: '.length);
      }
      const listIndex = lines.findIndex(line => line.startsWith('Attached files'));
      if (listIndex === -1) return null;
      const files = [];
      const blockStart = lineStarts[startIdx];
      // End marker matched to its own length, so user words on the same
      // line stay outside the folded block.
      const blockEnd = lineStarts[endIdx] + endMatch[1].length;
      for (let index = listIndex + 1; index < endIdx; index += 1) {
        const line = lines[index];
        if (!line.startsWith('- ')) continue;
        const match = /^- "((?:[^"\\]|\\.)*)" \((\d+(?:\.\d+)? (?:B|KiB|MiB|GiB|TiB))\)(?:; original=("(?:[^"\\]|\\.)*"))?/.exec(line);
        if (match === null) continue;
        let original = undefined;
        if (match[3] !== undefined) {
          try { original = JSON.parse(match[3]); } catch { original = match[3]; }
        }
        files.push({ path: match[1], size: match[2], original });
      }
      if (files.length === 0) {
        console.warn('dsh-paste-input: attachment block parsed with no files:', text.slice(0, 200));
        return null;
      }
      return { root, manifest, files, blockStart, blockEnd, raw: text.slice(blockStart, blockEnd) };
    }

    /** Parse every attachment block in a bubble text (multi-file sends produce one block per file). */
    function parseAttachmentBlocks(text) {
      const blocks = [];
      let cursor = 0;
      while (cursor < text.length) {
        const remaining = text.slice(cursor);
        const parsed = parseAttachmentBlock(remaining);
        if (parsed === null) break;
        const blockStart = parsed.blockStart + cursor;
        const blockEnd = parsed.blockEnd + cursor;
        blocks.push({
          root: parsed.root,
          manifest: parsed.manifest,
          files: parsed.files,
          blockStart,
          blockEnd,
          raw: text.slice(blockStart, blockEnd),
        });
        cursor = blockEnd;
      }
      return blocks;
    }

    // ── bubble-side attachment folding: hide the raw path block in user
    // bubbles and render attachment chips in its place (DOM projection; the
    // original text stays in the DOM for copy/logs, React re-renders are
    // re-folded by the observer).
    const warned = new Set();
    function foldAttachmentDiv(div) {
      const text = div.textContent ?? '';
      // Marker-only format; the original text div is hidden with CSS (React
      // never rewrites data attributes the way it rewrites textContent), and
      // the user's own words plus chips render into one owned wrap.
      if (!text.includes('==== DSH_PASTE_INPUT_V1 ====')) return;
      const blocks = parseAttachmentBlocks(text);
      if (blocks.length === 0) {
        // Not a foldable block; warn once per container (the sweep retries,
        // so an earlier parse miss can still fold later).
        if (!warned.has(div)) {
          warned.add(div);
          console.warn('dsh-paste-input: fold skipped (parse failed):', text.slice(0, 300));
        }
        return;
      }
      if (div.dataset.pasteFolded === undefined) div.dataset.pasteFolded = '1';
      if (div.dataset.pasteId === undefined) div.dataset.pasteId = id();
      const pasteId = div.dataset.pasteId;
      // If this exact container already has a live wrap, leave it. The
      // container's textContent is unchanged (a React rebuild would hand us a
      // fresh element without our data-paste-id), so the existing chips are
      // still valid. Rebuilding on every observer tick tears the subtree down
      // and re-inserts it ~8×/s for nothing, janking the page. Stale wraps from
      // React-rebuilt siblings are reaped by the orphan sweep in foldScan().
      if (div.parentElement !== null) {
        const existing = div.parentElement.querySelector('[data-paste-folded="container"][data-for="' + pasteId + '"]');
        if (existing !== null) return;
      }
      const wrap = document.createElement('div');
      wrap.className = 'dshca-chat-attachments';
      wrap.dataset.pasteFolded = 'container';
      wrap.dataset.for = pasteId;
      // Interleaved projection in source order: the user's own words before
      // each attachment block, then that block's file chips. Words around
      // different blocks keep their relative order (a multi-file send renders
      // text/chip/text/chip instead of pooling every chip after one merged
      // text block), and whitespace-only gaps between adjacent blocks collapse
      // so their chips flow as one run. Segments are trimmed of the protocol's
      // guard blank lines (the marker block owns those, not the user's text).
      let pos = 0;
      for (const block of blocks) {
        const before = text.slice(pos, block.blockStart).trim();
        if (before !== '') {
          const words = document.createElement('div');
          words.className = 'dshca-chat-usertext';
          words.textContent = before;
          wrap.appendChild(words);
        }
        for (const file of block.files) {
          const chip = document.createElement('div');
          chip.className = 'dshca-chat-chip';
          const icon = document.createElement('span');
          icon.className = 'dshca-chat-chip-icon';
          icon.setAttribute('aria-hidden', 'true');
          icon.innerHTML = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M5.2 8.6 9.8 4a2.1 2.1 0 1 1 3 3l-5.9 5.9a3.4 3.4 0 0 1-4.8-4.8l6-6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
          const name = document.createElement('span');
          name.className = 'dshca-chat-chip-name';
          name.textContent = file.path;
          const meta = document.createElement('span');
          meta.className = 'dshca-chat-chip-meta';
          meta.textContent = file.size;
          const absolute = block.root + '/' + file.path;
          const tip = document.createElement('div');
          tip.className = 'dshca-chat-tip';
          const tipLines = [];
          if (block.raw !== undefined) {
            // Full original attachment block, exactly as sent (root path,
            // protocol header, manifest, file list).
            tipLines.push(block.raw);
            if (file.original !== undefined && file.original !== file.path) {
              tipLines.push('原始：' + file.original);
            }
            tipLines.push('点击复制完整路径');
          } else {
            // Legacy folded rows (parsed before the raw slice existed).
            tipLines.push(file.path, '大小：' + file.size, '位置：' + absolute);
            if (block.manifest !== '') tipLines.push('清单：' + block.manifest);
            if (file.original !== undefined && file.original !== file.path) tipLines.push('原始：' + file.original);
            tipLines.push('点击复制完整路径');
          }
          tip.textContent = tipLines.join('\n');
          chip.appendChild(icon);
          chip.appendChild(name);
          chip.appendChild(meta);
          chip.appendChild(tip);
          chip.addEventListener('click', () => {
            navigator.clipboard?.writeText(absolute).then(
              () => showToast('已复制路径：' + absolute),
              () => showToast('复制失败：' + absolute),
            );
          });
          wrap.appendChild(chip);
        }
        pos = block.blockEnd;
      }
      const after = text.slice(pos).trim();
      if (after !== '') {
        const words = document.createElement('div');
        words.className = 'dshca-chat-usertext';
        words.textContent = after;
        wrap.appendChild(words);
      }
      div.parentElement?.insertBefore(wrap, div.nextSibling);
    }

    function foldScan() {
      // Remove orphan wraps whose owning text div no longer exists (React
      // rebuilds elements and may leave our old wraps behind).
      for (const wrap of document.querySelectorAll('[data-paste-folded="container"]')) {
        const owner = wrap.dataset.for;
        if (owner === undefined) { wrap.remove(); continue; }
        if (document.querySelector('[data-paste-id="' + owner + '"]') === null) wrap.remove();
      }
      // Text-driven scan: no dependency on DSH's internal DOM markers (they
      // differ across dist builds). Any text node carrying the attachment
      // header gets its container folded into chips.
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const seen = new Set();
      let node;
      while ((node = walker.nextNode()) !== null) {
        const text = node.textContent ?? '';
        if (!text.includes('DSH_PASTE_INPUT_V1')) continue;
        const container = node.parentElement;
        if (container === null || seen.has(container)) continue;
        // Never fold inside our own injected wraps: the file tooltip quotes the
        // raw attachment block verbatim, so its text carries the same marker we
        // scan for. Folding it would mint a fresh tooltip that again carries
        // the marker, and this live TreeWalker would visit that new text node,
        // fold it, mint another tooltip, ... forever — freezing the page.
        if (container.closest('[data-paste-folded="container"]') !== null) continue;
        seen.add(container);
        if (container.dataset.pasteFolded !== undefined) {
          // React may have removed our chip wrap on re-render; re-insert.
          try { foldAttachmentDiv(container); } catch { /* best-effort */ }
          continue;
        }
        try { foldAttachmentDiv(container); } catch (cause) { console.warn('dsh-paste-input fold failed:', cause); }
      }
    }

    const inject = ['slots', 'conversation', 'sessions', 'inputTriggers'];

    function apply(ctx) {
      const sessions = ctx.get('sessions');
      const conversation = ctx.get('conversation');
      const inputTriggers = ctx.get('inputTriggers');

      // Bubble folding observer, registered first so later apply failures can
      // never disable it; every chat-flow mutation re-scans (debounced).
      let foldTimer = null;
      const chatObserver = new MutationObserver(() => {
        if (foldTimer !== null) return;
        foldTimer = setTimeout(() => {
          foldTimer = null;
          try { foldScan(); } catch { /* folding is best-effort */ }
        }, 120);
      });
      try {
        if (document.body !== null) {
          // Live diagnostic marker: the rev of the bundle the browser really
          // loaded (from the boot graph, so it stays correct across rebuilds).
          const boot = globalThis.__DSH_BOOT__;
          const self = boot?.entries?.find(entry => entry.id === 'dsh-drop-preview');
          document.body.dataset.pasteInputRev = self?.rev ?? 'unknown';
        }
        chatObserver.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
          attributes: true,
          attributeFilter: ['style', 'class', 'data-paste-folded'],
        });
      } catch (cause) { console.warn('dsh-paste-input: observer setup failed:', cause); }
      // Fallback sweeps: cover observer loss and late-mounted bubbles.
      const sweep = setInterval(() => { try { foldScan(); } catch { /* best-effort */ } }, 2000);
      try { foldScan(); } catch (cause) { console.warn('dsh-paste-input: initial fold failed:', cause); }
      ctx.effect(() => () => {
        chatObserver.disconnect();
        clearInterval(sweep);
        if (foldTimer !== null) clearTimeout(foldTimer);
      }, 'dsh-paste-input: bubble fold observer');

      const source = {
        trigger: '@',
        name: SOURCE,
        order: 1000,
        candidates: () => Promise.resolve([]),
        onPick: () => undefined,
        codec: {
          clipboardText: ref => records.get(ref)?.label ?? `attachment:${ref}`,
          serialize: (ref, signal) => {
            const record = records.get(ref);
            if (record === undefined) return Promise.reject(new Error('Attachment selection is no longer available in this browser tab'));
            return upload(record, signal);
          },
        },
      };
      ctx.effect(() => inputTriggers.registerSource(source), 'dsh-paste-input: reference codec');

      // Global paste interception: clipboard files become attachments; plain
      // text keeps the browser default. First-time paste shows a notice modal.
      const onPaste = event => {
        const files = [...(event.clipboardData?.files ?? [])];
        if (files.length === 0) return;
        event.preventDefault();
        const proceed = () => {
          const sessionId = sessions.list?.getSnapshot()?.current;
          if (sessionId === undefined) { showToast('请先打开一个会话。'); return; }
          let items;
          try { items = filesFromList(files); } catch (cause) {
            showToast(cause instanceof Error ? cause.message : String(cause));
            return;
          }
          add(sessionId, items).catch(cause => {
            showToast(cause instanceof Error ? cause.message : String(cause));
          });
        };
        if (noticeDismissed) proceed();
        else showPasteNotice(proceed, () => {});
      };
      document.addEventListener('paste', onPaste);
      ctx.effect(() => () => document.removeEventListener('paste', onPaste), 'dsh-paste-input: paste listener');

      // Whole-page file drop, registered at apply level (independent of any
      // slot rendering): files dropped anywhere join the attachment queue.
      const onDragover = event => {
        if ([...event.dataTransfer.items].some(item => item.kind === 'file')) event.preventDefault();
      };
      const onDrop = event => {
        const hasFiles = (event.dataTransfer?.files?.length ?? 0) > 0
          || [...(event.dataTransfer?.items ?? [])].some(item => item.kind === 'file');
        if (!hasFiles) return;
        event.preventDefault();
        const sessionId = sessions.list?.getSnapshot()?.current;
        if (sessionId === undefined) { showToast('请先打开一个会话。'); return; }
        filesFromDrop(event.dataTransfer).then(
          items => showDropPreview(sessionId, items),
          cause => showToast(cause instanceof Error ? cause.message : String(cause)),
        );
      };
      document.addEventListener('dragover', onDragover);
      document.addEventListener('drop', onDrop);
      ctx.effect(() => () => {
        document.removeEventListener('dragover', onDragover);
        document.removeEventListener('drop', onDrop);
      }, 'dsh-paste-input: page drop listener');



      const inputFor = sessionId => {
        const actx = sessions.scope(sessionId);
        if (actx === undefined) throw new Error(`Attachment session is not active: ${sessionId}`);
        return conversation.input.for(actx);
      };

      const add = async (sessionId, items) => {
        validateItems(items);
        const input = inputFor(sessionId);
        let snapshot = input.state.getSnapshot();
        if (snapshot.phase !== 'plain') throw new Error('Wait for the current input operation to finish');
        if (snapshot.draft !== '' && !/\s$/u.test(snapshot.draft)) {
          input.setDraft(`${snapshot.draft} `);
          snapshot = input.state.getSnapshot();
        }
        // One record per file: every file gets its own chip in the composer,
        // its own upload batch, and its own bubble chip, so the user can
        // remove a single file instead of the whole selection.
        for (const item of items) {
          const ref = id();
          const label = item.path;
          const record = { ref, sessionId, items: [item], total: item.file.size, label, status: 'ready', uploaded: 0 };
          records.set(ref, record);
          const accepted = input.insertReference({
            source: SOURCE,
            ref,
            // DSH's textarea reference cell is a fixed-width compact chip. Keep
            // both the file affordance and the beginning of its name visible;
            // the full label and size remain in our dock immediately above it.
            label: compactReferenceLabel(label),
            clipboardText: `[attachment: ${label}]`,
          }, {
            start: snapshot.draft.length,
            end: snapshot.draft.length,
            draftRev: snapshot.draftRev,
          });
          if (!accepted) {
            records.delete(ref);
            throw new Error('The DSH composer changed before the attachment could be inserted');
          }
          snapshot = input.state.getSnapshot();
          if (typeof input.state.subscribe === 'function') {
            const unsubscribe = input.state.subscribe(() => {
              const current = input.state.getSnapshot();
              const alive = current.occurrences.some(occurrence => occurrence.source === SOURCE && occurrence.ref === ref);
              if (alive || record.inflight !== undefined) return;
              unsubscribe();
              records.delete(ref);
              changed();
            });
          }
        }
        changed();
      };

      const previewUrls = new Set();
      const revokePreviews = () => {
        for (const url of previewUrls) {
          try { URL.revokeObjectURL(url); } catch { /* best-effort */ }
        }
        previewUrls.clear();
      };

      function showDropPreview(sessionId, items, options = {}) {
        const allowSave = options.allowSave !== false;
        try { validateItems(items); } catch (cause) {
          showToast(cause instanceof Error ? cause.message : String(cause));
          return;
        }
        const overlay = document.createElement('div');
        overlay.className = 'dshdp-overlay';
        overlay.style.background = themeColor('--dsw-alias-bg-overlay', 'rgba(0, 0, 0, 0.62)');
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', 'Dropped file preview');
        const card = document.createElement('div');
        card.className = 'dshdp-card';
        card.style.background = themeColor('--dsw-alias-bg-layer-2', '#151517');
        card.style.color = themeColor('--dsw-alias-label-primary', '#e8e8e8');
        const head = document.createElement('div');
        head.className = 'dshdp-head';
        const headTitle = document.createElement('div');
        headTitle.className = 'dshdp-head-title';
        headTitle.textContent = '文件预览 · ' + items.length + ' 个文件';
        const headClose = document.createElement('button');
        headClose.type = 'button';
        headClose.className = 'dshdp-btn';
        headClose.textContent = '✕';
        headClose.setAttribute('aria-label', 'Close preview');
        head.appendChild(headTitle);
        head.appendChild(headClose);
        const sub = document.createElement('div');
        sub.className = 'dshdp-sub';
        sub.textContent = allowSave
          ? '确认后将文件复制进会话附件目录并随消息发送给 AI；也可以先存入左下角「文件盒」，随时点开预览。'
          : '确认后将文件复制进会话附件目录并随消息发送给 AI。';
        const list = document.createElement('div');
        list.className = 'dshdp-list';
        const pathMap = new Map();
        for (const item of items) pathMap.set(item.path, item.file);
        for (const item of items) {
          const row = document.createElement('div');
          row.className = 'dshdp-item';
          const thumb = document.createElement('div');
          thumb.className = 'dshdp-thumb';
          const body = document.createElement('div');
          body.className = 'dshdp-body';
          const name = document.createElement('div');
          name.className = 'dshdp-name';
          name.textContent = item.path;
          name.title = item.path;
          const meta = document.createElement('div');
          meta.className = 'dshdp-meta';
          meta.textContent = humanBytes(item.file.size) + (item.file.type ? ' · ' + item.file.type : '');
          const kind = fileKind(item.file);
          if (kind === 'image') {
            const img = document.createElement('img');
            img.alt = item.path;
            const blobUrl = URL.createObjectURL(item.file);
            previewUrls.add(blobUrl);
            img.src = blobUrl;
            previewImage(item.file).then(src => {
              if (img.isConnected && src !== '') img.src = src;
            });
            img.onerror = () => {
              img.remove();
              const note = document.createElement('span');
              note.textContent = '无法预览';
              thumb.appendChild(note);
            };
            thumb.appendChild(img);
            img.addEventListener('click', () => openImageViewer(img.src, item.path, { file: item.file, onSaved: () => refreshBox() }));
            const badge = document.createElement('span');
            badge.className = 'dshdp-badge';
            badge.textContent = '图片预览';
            body.appendChild(name);
            body.appendChild(meta);
            body.appendChild(badge);
          } else {
            thumb.textContent = '📄';
            body.appendChild(name);
            body.appendChild(meta);
            if (kind === 'text') {
              const isMd = /\.(md|markdown)$/i.test(item.path);
              if (isMd) {
                const placeholder = document.createElement('div');
                placeholder.className = 'dshdp-md';
                placeholder.textContent = 'Loading preview…';
                body.appendChild(placeholder);
                previewText(item.file).then(result => {
                  if (!placeholder.isConnected) return;
                  placeholder.remove();
                  const container = document.createElement('div');
                  container.className = 'dshdp-md';
                  container.innerHTML = renderMarkdown(result.text, src => resolveImageKey(src, item.path, pathMap));
                  for (const img of container.querySelectorAll('.dshdp-md-img')) {
                    const key = img.dataset.srcKey;
                    const file = pathMap.get(key);
                    const markMissing = () => {
                      img.remove();
                      const note = document.createElement('span');
                      note.className = 'dshdp-md-img-missing';
                      note.textContent = '图片未找到：' + key + '（已尝试在拖入文件和当前工作区中查找）';
                      body.appendChild(note);
                    };
                    if (file !== undefined) {
                      const source = file.size > 8 * 1024 * 1024 ? file.slice(0, 8 * 1024 * 1024) : file;
                      previewImage(source).then(src => {
                        if (!img.isConnected || src === '') return;
                        img.src = src;
                        img.addEventListener('click', () => openImageViewer(src, img.alt || key, { onSaved: () => refreshBox() }));
                      });
                    } else if (sessionId !== undefined) {
                      const endpoint = `${API}/image?sessionId=${encodeURIComponent(sessionId)}&rel=${encodeURIComponent(key)}&md=${encodeURIComponent(item.path)}&t=${Date.now()}`;
                      img.src = endpoint;
                      img.addEventListener('click', () => openImageViewer(endpoint, img.alt || key, { onSaved: () => refreshBox() }));
                      img.addEventListener('error', () => markMissing());
                    } else {
                      markMissing();
                    }
                  }
                  body.appendChild(container);
                  if (result.truncated) {
                    const note = document.createElement('span');
                    note.className = 'dshdp-badge';
                    note.textContent = '预览截断（文本上限 50 万字符，字节上限 1MB）';
                    body.appendChild(note);
                  }
                });
              } else {
                const pre = document.createElement('pre');
                pre.className = 'dshdp-text';
                pre.textContent = 'Loading preview…';
                body.appendChild(pre);
                previewText(item.file).then(result => {
                  if (!pre.isConnected) return;
                  pre.textContent = result.text === '' ? '(空文件或无法读取)' : result.text;
                  if (result.truncated) {
                    const note = document.createElement('span');
                    note.className = 'dshdp-badge';
                    note.textContent = '预览截断（文本上限 50 万字符，字节上限 1MB）';
                    body.appendChild(note);
                  }
                });
              }
            } else {
              const badge = document.createElement('span');
              badge.className = 'dshdp-badge';
              badge.textContent = '不支持内联预览，将作为附件发送';
              body.appendChild(badge);
            }
          }
          row.appendChild(thumb);
          row.appendChild(body);
          list.appendChild(row);
        }
        const foot = document.createElement('div');
        foot.className = 'dshdp-foot';
        const cancel = document.createElement('button');
        cancel.type = 'button';
        cancel.className = 'dshdp-btn';
        cancel.textContent = '取消';
        const save = allowSave ? document.createElement('button') : undefined;
        if (save !== undefined) {
          save.type = 'button';
          save.className = 'dshdp-btn';
          save.textContent = '存入文件盒';
        }
        const send = document.createElement('button');
        send.type = 'button';
        send.className = 'dshdp-btn dshdp-primary';
        send.textContent = '发送给 AI';
        foot.appendChild(cancel);
        if (save !== undefined) foot.appendChild(save);
        foot.appendChild(send);
        card.appendChild(head);
        card.appendChild(sub);
        card.appendChild(list);
        card.appendChild(foot);
        overlay.appendChild(card);
        document.body.appendChild(overlay);
        const close = () => {
          overlay.remove();
          revokePreviews();
        };
        const onKey = event => {
          if (event.key === 'Escape') {
            document.removeEventListener('keydown', onKey);
            close();
          }
        };
        document.addEventListener('keydown', onKey);
        cancel.addEventListener('click', () => {
          document.removeEventListener('keydown', onKey);
          close();
        });
        headClose.addEventListener('click', () => {
          document.removeEventListener('keydown', onKey);
          close();
        });
        overlay.addEventListener('click', event => {
          if (event.target === overlay) {
            document.removeEventListener('keydown', onKey);
            close();
          }
        });
        if (save !== undefined) {
          save.addEventListener('click', () => {
            save.disabled = true;
            const chain = items.reduce(
              (promise, item) => promise.then(() => boxSave(item.file)),
              Promise.resolve(),
            );
            chain.then(async () => {
              document.removeEventListener('keydown', onKey);
              close();
              await refreshBox();
              showToast('已存入文件盒（' + items.length + ' 个文件），点击左下角「文件盒」随时预览。');
            }).catch(cause => {
              showToast(cause instanceof Error ? cause.message : String(cause));
              save.disabled = false;
            });
          });
        }
        send.addEventListener('click', () => {
          send.disabled = true;
          const chain = items.reduce(
            (promise, item) => promise.then(() => add(sessionId, [item])),
            Promise.resolve(),
          );
          chain.then(() => {
            document.removeEventListener('keydown', onKey);
            close();
          }).catch(cause => {
            showToast(cause instanceof Error ? cause.message : String(cause));
            send.disabled = false;
          });
        });
      }

      const boxItems = new Map();
      const boxThumbs = new Map();
      async function refreshBox() {
        try {
          const list = await boxList();
          boxItems.clear();
          for (const record of list) boxItems.set(record.id, record);
          for (const record of list) {
            if (boxThumbs.has(record.id)) continue;
            if ((record.size ?? 0) > 2 * 1024 * 1024) continue;
            if (fileKind(boxFile(record)) !== 'image') continue;
            void previewImage(boxFile(record)).then(src => {
              if (src === '' || !boxItems.has(record.id)) return;
              boxThumbs.set(record.id, src);
              changed();
            });
          }
        } catch { boxItems.clear(); }
        changed();
      }
      void refreshBox();
      registerBoxRefresh(() => refreshBox());

      const remove = (sessionId, occurrence) => {
        const input = inputFor(sessionId);
        const snapshot = input.state.getSnapshot();
        if (snapshot.phase !== 'plain') return;
        input.setDraft(snapshot.draft.slice(0, occurrence.offset) + snapshot.draft.slice(occurrence.offset + 1));
        records.delete(occurrence.ref);
        changed();
      };

      ctx.inject(['slots', 'conversation', 'sessions', 'inputTriggers'], scope => {
        scope.slots.inject('conversation.input.left', () => scope.slots.register({
          name: 'conversation.input.left',
          id: 'dsh-drop-preview-button',
          order: -100,
          inject: sessionId => ({ add: items => add(sessionId, items) }),
        }, AttachButton));
        scope.slots.inject('conversation.input.left', () => scope.slots.register({
          name: 'conversation.input.left',
          id: 'dsh-drop-preview-screenshot',
          order: -90,
          inject: sessionId => ({
            add: items => add(sessionId, items),
            refreshBox,
          }),
        }, ScreenshotButton));
        scope.slots.inject('conversation.input.dock', () => scope.slots.register({
          name: 'conversation.input.dock',
          id: 'dsh-drop-preview-box',
          order: 0,
          inject: () => ({
            boxItems,
            boxThumbs,
            onPreview: record => {
              const sessionId = sessions.list?.getSnapshot()?.current;
              showDropPreview(sessionId, [{ file: boxFile(record), path: record.name }], { allowSave: false });
            },
            onDelete: async idValue => {
              try {
                await boxDelete(idValue);
                await refreshBox();
              } catch (cause) {
                showToast(cause instanceof Error ? cause.message : String(cause));
              }
            },
            onRecognize: async record => {
              try {
                showToast('正在调用外挂识图模型…');
                const text = await recognizeImageFile(boxFile(record));
                const textFile = visionTextFile(record.name, text);
                await boxSave(textFile);
                await refreshBox();
                showToast(`识别完成，文本文件已存入文件盒：${textFile.name}`);
              } catch (cause) {
                showToast(formatVisionError(cause));
              }
            },
            onClear: async () => {
              try {
                await boxClear();
                await refreshBox();
              } catch (cause) {
                showToast(cause instanceof Error ? cause.message : String(cause));
              }
            },
          }),
        }, FileBoxDock));
        scope.slots.inject('conversation.input.dock', () => scope.slots.register({
          name: 'conversation.input.dock',
          id: 'dsh-drop-preview-dock',
          order: 5,
          inject: sessionId => ({ remove: occurrence => remove(sessionId, occurrence) }),
        }, AttachmentDock));
        scope.slots.inject('settings.section', () => scope.slots.register({
          name: 'settings.section',
          id: 'attachments',
          order: 20,
          label: () => attachmentCopy().nav,
          inject: () => ({ sessions }),
        }, AttachmentSettings));
      });
    }

    return { apply, inject };
  },
});
