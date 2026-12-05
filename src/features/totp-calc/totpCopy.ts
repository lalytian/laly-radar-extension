import type { Lang } from '../../types/radar';

export interface TotpCopy {
  title: string;
  subtitle: string;
  zeroPersistNotice: string;
  inputLabel: string;
  inputPlaceholder: string;
  pasteOrUploadBtn: string;
  clearBtn: string;
  digitsLabel: string;
  periodLabel: string;
  algoLabel: string;
  emptyHint: string;
  nextCodeLabel: string;
  copiedHint: string;
  invalidBase32Hint: string;
  unsupportedOtpHint: string;
  qrDecodeFailHint: string;
}

export const TOTP_COPY: Record<Lang, TotpCopy> = {
  zh: {
    title: '2FA 验证码实时换算',
    subtitle: '仅做 TOTP 算法实时换算 · 切走频道即清空内存 UI，不保存任何密钥',
    zeroPersistNotice: '隐私安全：零存储持久化、零联网请求，密钥仅在当次换算的浏览器内存中处理。',
    inputLabel: '输入密钥 / otpauth:// / 多行批量',
    inputPlaceholder: '支持空格/小写 Base32、名称|密钥，或 otpauth://totp/...\n例如：\nJBSWY3DPEHPK3PXP\nGitHub | JBSWY3DPEHPK3PXP',
    pasteOrUploadBtn: '截图识码',
    clearBtn: '清空密钥',
    digitsLabel: '位数',
    periodLabel: '步长',
    algoLabel: '算法',
    emptyHint: '粘贴 Base32 密钥、otpauth:// 链接，或直接 Ctrl+V 粘贴二维码截图即可出码',
    nextCodeLabel: '下期预告',
    copiedHint: '已复制',
    invalidBase32Hint: 'Base32 密钥格式无效（仅支持 A-Z 与 2-7）',
    unsupportedOtpHint: '暂仅支持 TOTP（不支持 HOTP）',
    qrDecodeFailHint: '截图中未识别到有效二维码',
  },
  en: {
    title: '2FA TOTP Live Calculator',
    subtitle: 'Stateless TOTP calculation only · Zero storage, zero network uploads',
    zeroPersistNotice: 'Privacy First: Zero persistence & zero network calls — secrets stay strictly ephemeral in memory.',
    inputLabel: 'Secret Key / otpauth:// / Batch Lines',
    inputPlaceholder: 'Paste Base32 secret, label|secret, or otpauth://totp/...\nExample:\nJBSWY3DPEHPK3PXP\nGitHub | JBSWY3DPEHPK3PXP',
    pasteOrUploadBtn: 'Scan QR Image',
    clearBtn: 'Clear',
    digitsLabel: 'Digits',
    periodLabel: 'Period',
    algoLabel: 'Algo',
    emptyHint: 'Enter a Base32 key, otpauth:// URI, or Ctrl+V paste a QR screenshot',
    nextCodeLabel: 'Next',
    copiedHint: 'Copied',
    invalidBase32Hint: 'Invalid Base32 secret (expected A-Z and 2-7)',
    unsupportedOtpHint: 'Only TOTP is supported (HOTP unsupported)',
    qrDecodeFailHint: 'No valid QR code found in image',
  },
};
