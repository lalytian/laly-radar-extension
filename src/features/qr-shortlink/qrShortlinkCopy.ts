import type { Lang } from '../../types/radar';

export interface QrShortlinkCopy {
  title: string;
  subtitle: string;
  tabs: { qr: string; shortlink: string };
  genTitle: string;
  genPlaceholder: string;
  useActiveTabBtn: string;
  eccLabel: string;
  copyPngBtn: string;
  downloadPngBtn: string;
  downloadSvgBtn: string;
  copiedHint: string;
  decodeTitle: string;
  decodeHint: string;
  chooseFileBtn: string;
  decodeFailHint: string;
  decodedLabel: string;
  copyTextBtn: string;
  openUrlBtn: string;
  sendToTotpBtn: string;
  shortTitle: string;
  shortPlaceholder: string;
  ttlLabel: string;
  createShortBtn: string;
  creatingBtn: string;
  backendPendingTitle: string;
  backendPendingBody: string;
  invalidTargetHint: string;
  privateHostHint: string;
  selfDomainHint: string;
  loginRequiredHint: string;
  loginCta: string;
  rateLimitCountdown: (sec: number) => string;
  toQrBtn: string;
  historyTitle: string;
  noHistoryHint: string;
  burnOnceLabel: string;
  expiredLabel: string;
}

export const QR_SHORTLINK_COPY: Record<Lang, QrShortlinkCopy> = {
  zh: {
    title: '二维码 & 极速失效短链',
    subtitle: '二维码全程本地离线生成与识图；短链仅在创建时请求 lalyvip.com',
    tabs: { qr: '二维码工坊', shortlink: '极速短链' },
    genTitle: '生成二维码',
    genPlaceholder: '输入网址、文本或 otpauth:// 内容…',
    useActiveTabBtn: '当前页 URL',
    eccLabel: '容错',
    copyPngBtn: '复制图片',
    downloadPngBtn: 'PNG',
    downloadSvgBtn: 'SVG',
    copiedHint: '已复制',
    decodeTitle: '图片识码 (Ctrl+V 粘贴 / 上传)',
    decodeHint: '支持直接 Ctrl+V 粘贴截图，或拖入 / 选择二维码图片自动识别',
    chooseFileBtn: '选择图片',
    decodeFailHint: '未识别到有效二维码，请换清晰截图重试',
    decodedLabel: '识别结果',
    copyTextBtn: '复制内容',
    openUrlBtn: '打开链接',
    sendToTotpBtn: '导入 2FA 换算',
    shortTitle: '创建阅后即焚 / 定时失效短链',
    shortPlaceholder: '粘贴需要缩短的公网 https:// 链接…',
    ttlLabel: '失效策略',
    createShortBtn: '生成极速短链',
    creatingBtn: '生成中…',
    backendPendingTitle: '短链后端接口待上线（契约已冻结）',
    backendPendingBody: '已发送请求至 lalyvip.com/deal/api/shortlink 但服务端尚未启用。契约就绪上线后立即可用，二维码功能可继续离线使用。',
    invalidTargetHint: '请输入有效的公网 http:// 或 https:// 网址',
    privateHostHint: '安全限制：禁止为内网、localhost 或保留 IP 生成公网短链',
    selfDomainHint: '安全限制：禁止将 lalyvip.com 本站域名设为短链目标以防自跳转循环',
    loginRequiredHint: '为防钓鱼滥用，创建极速失效短链需先登录 lalyvip.com 账号',
    loginCta: '立即登录',
    rateLimitCountdown: (sec) => `触发接口频率限制，请 ${sec}s 后再试`,
    toQrBtn: '转二维码',
    historyTitle: '本地最近记录',
    noHistoryHint: '暂无短链记录，创建后将保存在本地',
    burnOnceLabel: '阅后即焚 · 限1次',
    expiredLabel: '已过期',
  },
  en: {
    title: 'QR Studio & Ephemeral Shortlink',
    subtitle: 'QR encoding/decoding runs 100% offline; shortlinks call lalyvip.com on demand',
    tabs: { qr: 'QR Studio', shortlink: 'Ephemeral Links' },
    genTitle: 'Generate QR',
    genPlaceholder: 'Enter URL, text, or otpauth:// URI…',
    useActiveTabBtn: 'Active Tab',
    eccLabel: 'ECC',
    copyPngBtn: 'Copy PNG',
    downloadPngBtn: 'PNG',
    downloadSvgBtn: 'SVG',
    copiedHint: 'Copied',
    decodeTitle: 'Decode QR Image (Ctrl+V / Upload)',
    decodeHint: 'Paste a screenshot anywhere here (Ctrl+V), drop an image, or pick a file',
    chooseFileBtn: 'Pick Image',
    decodeFailHint: 'No valid QR code found in image',
    decodedLabel: 'Decoded Payload',
    copyTextBtn: 'Copy',
    openUrlBtn: 'Open',
    sendToTotpBtn: 'Send to 2FA Calc',
    shortTitle: 'Create Burn-After-Read / Expiring Shortlink',
    shortPlaceholder: 'Paste a public https:// URL to shorten…',
    ttlLabel: 'Expiry Policy',
    createShortBtn: 'Create Shortlink',
    creatingBtn: 'Creating…',
    backendPendingTitle: 'Shortlink backend awaiting deploy (contract frozen)',
    backendPendingBody: 'lalyvip.com/deal/api/shortlink is not enabled yet. Once deployed by the backend team, shortlinks work immediately.',
    invalidTargetHint: 'Please enter a valid public http:// or https:// URL',
    privateHostHint: 'Blocked: localhost, private, and reserved IPs cannot be shortened',
    selfDomainHint: 'Blocked: lalyvip.com URLs cannot be shortened to prevent self-redirect loops',
    loginRequiredHint: 'Sign in to lalyvip.com first to create ephemeral shortlinks (anti-abuse policy)',
    loginCta: 'Sign In',
    rateLimitCountdown: (sec) => `Rate limited — retry in ${sec}s`,
    toQrBtn: 'To QR',
    historyTitle: 'Local Recent Links',
    noHistoryHint: 'No recent shortlinks yet',
    burnOnceLabel: 'Burn-after-read · 1 click',
    expiredLabel: 'Expired',
  },
};
