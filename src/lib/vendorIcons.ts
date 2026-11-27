export type SvgShape =
  | {
      tag: 'path';
      d: string;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      strokeLinecap?: 'round' | 'butt' | 'square';
      strokeLinejoin?: 'round' | 'miter' | 'bevel';
      opacity?: number;
    }
  | {
      tag: 'circle';
      cx: number;
      cy: number;
      r: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      tag: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      rx?: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    }
  | {
      tag: 'polygon';
      points: string;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
    };

export interface BuiltinVendorIcon {
  id: string;
  label: string;
  color: string;
  bg: string;
  domains: string[];
  keywords: string[];
  shapes: SvgShape[];
}

export const BUILTIN_VENDOR_ICONS: BuiltinVendorIcon[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    color: '#10a37f',
    bg: '#ecfdf5',
    domains: ['openai.com', 'chatgpt.com', 'platform.openai.com'],
    keywords: ['openai', 'chatgpt'],
    shapes: [
      { tag: 'circle', cx: 12, cy: 12, r: 9, stroke: '#10a37f', strokeWidth: 2, fill: 'none' },
      { tag: 'polygon', points: '12,6 17,9 17,15 12,18 7,15 7,9', stroke: '#10a37f', strokeWidth: 1.8, fill: 'none' },
      { tag: 'circle', cx: 12, cy: 12, r: 2.2, fill: '#10a37f' },
    ],
  },
  {
    id: 'anthropic',
    label: 'Anthropic / Claude',
    color: '#d97757',
    bg: '#fff7ed',
    domains: ['anthropic.com', 'claude.ai', 'console.anthropic.com'],
    keywords: ['anthropic', 'claude'],
    shapes: [
      { tag: 'path', d: 'M12 4L18.5 20H15.5L12 10.8L8.5 20H5.5L12 4Z', fill: '#d97757' },
      { tag: 'rect', x: 8.5, y: 14.5, width: 7, height: 2.2, rx: 1, fill: '#d97757' },
    ],
  },
  {
    id: 'google',
    label: 'Google / Gemini',
    color: '#2563eb',
    bg: '#eff6ff',
    domains: ['aistudio.google.com', 'ai.google.dev', 'cloud.google.com', 'gemini.google.com', 'google.com'],
    keywords: ['gemini', 'google', 'ai studio', 'vertex', '谷歌'],
    shapes: [
      { tag: 'path', d: 'M12 3C12.8 8.2 15.8 11.2 21 12C15.8 12.8 12.8 15.8 12 21C11.2 15.8 8.2 12.8 3 12C8.2 11.2 11.2 8.2 12 3Z', fill: '#2563eb' },
      { tag: 'circle', cx: 18.5, cy: 5.5, r: 1.6, fill: '#f59e0b' },
    ],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    color: '#4d6bfe',
    bg: '#eef2ff',
    domains: ['deepseek.com', 'platform.deepseek.com', 'chat.deepseek.com'],
    keywords: ['deepseek', '深度求索'],
    shapes: [
      { tag: 'path', d: 'M4.5 14.5C4.5 9.5 8.5 5.8 13.8 6.2C17.2 6.5 19.8 9.2 19.5 12.8C19.2 16.5 15.8 19 11.6 18.8C8.8 18.7 6.3 17.2 4.5 14.5Z', fill: '#4d6bfe' },
      { tag: 'path', d: 'M16.5 7.2L20.5 4.8L19.2 9.4', fill: '#4d6bfe' },
      { tag: 'circle', cx: 14.5, cy: 11.2, r: 1.5, fill: '#ffffff' },
    ],
  },
  {
    id: 'xai',
    label: 'xAI / Grok',
    color: '#111827',
    bg: '#f3f4f6',
    domains: ['x.ai', 'grok.com', 'console.x.ai'],
    keywords: ['xai', 'grok'],
    shapes: [
      { tag: 'path', d: 'M5 5L19 19', stroke: '#111827', strokeWidth: 2.8, strokeLinecap: 'round' },
      { tag: 'path', d: 'M19 5L13.5 10.5M10.5 13.5L5 19', stroke: '#111827', strokeWidth: 2.8, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    color: '#f55036',
    bg: '#fff1f2',
    domains: ['groq.com', 'console.groq.com'],
    keywords: ['groq'],
    shapes: [
      { tag: 'circle', cx: 12, cy: 12, r: 7.5, stroke: '#f55036', strokeWidth: 2.8, fill: 'none' },
      { tag: 'path', d: 'M12 12H19.5V16.5', stroke: '#f55036', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
    ],
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    color: '#f97316',
    bg: '#fff7ed',
    domains: ['mistral.ai', 'console.mistral.ai'],
    keywords: ['mistral'],
    shapes: [
      { tag: 'rect', x: 4, y: 5, width: 4, height: 3.5, fill: '#f59e0b' },
      { tag: 'rect', x: 16, y: 5, width: 4, height: 3.5, fill: '#f59e0b' },
      { tag: 'rect', x: 4, y: 10.2, width: 16, height: 3.5, fill: '#f97316' },
      { tag: 'rect', x: 4, y: 15.5, width: 4, height: 3.5, fill: '#ea580c' },
      { tag: 'rect', x: 10, y: 15.5, width: 4, height: 3.5, fill: '#ea580c' },
      { tag: 'rect', x: 16, y: 15.5, width: 4, height: 3.5, fill: '#ea580c' },
    ],
  },
  {
    id: 'huggingface',
    label: 'Hugging Face',
    color: '#d97706',
    bg: '#fefce8',
    domains: ['huggingface.co'],
    keywords: ['huggingface', 'hugging face'],
    shapes: [
      { tag: 'circle', cx: 12, cy: 12, r: 8.5, fill: '#fbbf24', stroke: '#b45309', strokeWidth: 1.4 },
      { tag: 'circle', cx: 9.2, cy: 10.2, r: 1.2, fill: '#78350f' },
      { tag: 'circle', cx: 14.8, cy: 10.2, r: 1.2, fill: '#78350f' },
      { tag: 'path', d: 'M8.5 14.2C9.5 16 14.5 16 15.5 14.2', stroke: '#78350f', strokeWidth: 1.8, strokeLinecap: 'round', fill: 'none' },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    color: '#6366f1',
    bg: '#eef2ff',
    domains: ['openrouter.ai'],
    keywords: ['openrouter'],
    shapes: [
      { tag: 'circle', cx: 6, cy: 12, r: 2.3, fill: '#6366f1' },
      { tag: 'circle', cx: 17.5, cy: 6.8, r: 2.3, fill: '#6366f1' },
      { tag: 'circle', cx: 17.5, cy: 17.2, r: 2.3, fill: '#6366f1' },
      { tag: 'path', d: 'M8 11.2L15.5 7.4M8 12.8L15.5 16.6', stroke: '#6366f1', strokeWidth: 2, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'perplexity',
    label: 'Perplexity',
    color: '#0d9488',
    bg: '#f0fdfa',
    domains: ['perplexity.ai'],
    keywords: ['perplexity'],
    shapes: [
      { tag: 'path', d: 'M12 3.5V20.5M5.5 7.5L12 12L18.5 7.5M5.5 16.5L12 12L18.5 16.5', stroke: '#0d9488', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
    ],
  },
  {
    id: 'cohere',
    label: 'Cohere',
    color: '#2563eb',
    bg: '#eff6ff',
    domains: ['cohere.com', 'dashboard.cohere.com'],
    keywords: ['cohere'],
    shapes: [
      { tag: 'circle', cx: 8.8, cy: 12.5, r: 4.2, fill: '#3b82f6' },
      { tag: 'circle', cx: 15.5, cy: 8.8, r: 3.3, fill: '#10b981' },
      { tag: 'circle', cx: 15.8, cy: 15.8, r: 2.8, fill: '#f97316' },
    ],
  },
  {
    id: 'together',
    label: 'Together AI',
    color: '#0284c7',
    bg: '#f0f9ff',
    domains: ['together.ai', 'together.xyz'],
    keywords: ['together'],
    shapes: [
      { tag: 'circle', cx: 9.5, cy: 12, r: 4.8, stroke: '#0284c7', strokeWidth: 2.2, fill: 'none' },
      { tag: 'circle', cx: 14.5, cy: 12, r: 4.8, stroke: '#38bdf8', strokeWidth: 2.2, fill: 'none' },
    ],
  },
  {
    id: 'nvidia',
    label: 'NVIDIA',
    color: '#76b900',
    bg: '#f7fee7',
    domains: ['build.nvidia.com', 'nvidia.com'],
    keywords: ['nvidia', 'nim', '英伟达'],
    shapes: [
      { tag: 'path', d: 'M4 12C6.8 7.5 11.2 6 16 7.5C18.5 8.3 20 10.2 20 12.2C20 15.5 16.6 18 12.2 18C8.5 18 5.8 15.8 4 12Z', fill: '#76b900' },
      { tag: 'circle', cx: 12.6, cy: 12, r: 2.4, fill: '#ffffff' },
    ],
  },
  {
    id: 'github',
    label: 'GitHub',
    color: '#18181b',
    bg: '#f4f4f5',
    domains: ['github.com', 'github.blog', 'models.github.ai'],
    keywords: ['github', 'copilot'],
    shapes: [
      { tag: 'circle', cx: 12, cy: 12.5, r: 7.5, fill: '#18181b' },
      { tag: 'polygon', points: '7.5,8 9.2,4.8 11,7.5', fill: '#18181b' },
      { tag: 'polygon', points: '16.5,8 14.8,4.8 13,7.5', fill: '#18181b' },
      { tag: 'circle', cx: 9.6, cy: 12.4, r: 1.2, fill: '#ffffff' },
      { tag: 'circle', cx: 14.4, cy: 12.4, r: 1.2, fill: '#ffffff' },
    ],
  },
  {
    id: 'zhipu',
    label: '智谱 AI / BigModel',
    color: '#3b5bdb',
    bg: '#eef2ff',
    domains: ['bigmodel.cn', 'zhipuai.cn'],
    keywords: ['智谱', 'bigmodel', 'zhipu', 'glm'],
    shapes: [
      { tag: 'path', d: 'M6 6.5H18L6.5 17.5H18', stroke: '#3b5bdb', strokeWidth: 2.8, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
      { tag: 'circle', cx: 17.5, cy: 6.5, r: 1.6, fill: '#60a5fa' },
    ],
  },
  {
    id: 'moonshot',
    label: 'Kimi / 月之暗面',
    color: '#1e293b',
    bg: '#f1f5f9',
    domains: ['moonshot.cn', 'kimi.moonshot.cn', 'platform.moonshot.cn'],
    keywords: ['moonshot', 'kimi', '月之暗面'],
    shapes: [
      { tag: 'path', d: 'M15.8 5.2C11.2 5.4 7.5 9.2 7.7 13.8C7.9 17.6 11 20 14.8 19.6C11.8 18.8 10.2 15.8 10.8 12.5C11.3 9.5 13.4 7.2 15.8 5.2Z', fill: '#1e293b' },
      { tag: 'circle', cx: 16.8, cy: 8.2, r: 1.8, fill: '#38bdf8' },
    ],
  },
  {
    id: 'siliconflow',
    label: '硅基流动 SiliconFlow',
    color: '#7c3aed',
    bg: '#f5f3ff',
    domains: ['siliconflow.cn', 'siliconflow.com'],
    keywords: ['siliconflow', '硅基流动', '硅基'],
    shapes: [
      { tag: 'path', d: 'M16 6.5C12.5 5 8 6.5 8 9.4C8 12.2 16 11.8 16 14.8C16 17.6 11.2 19 8 17.2', stroke: '#7c3aed', strokeWidth: 2.8, strokeLinecap: 'round', fill: 'none' },
    ],
  },
  {
    id: 'modelscope',
    label: '魔搭 ModelScope',
    color: '#6d28d9',
    bg: '#f5f3ff',
    domains: ['modelscope.cn'],
    keywords: ['modelscope', '魔搭'],
    shapes: [
      { tag: 'polygon', points: '12,4 19,8 19,16 12,20 5,16 5,8', stroke: '#6d28d9', strokeWidth: 2, fill: '#ede9fe' },
      { tag: 'path', d: 'M8.5 15V9.5L12 13L15.5 9.5V15', stroke: '#6d28d9', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
    ],
  },
  {
    id: 'volcengine',
    label: '火山引擎 / 豆包',
    color: '#2563eb',
    bg: '#eff6ff',
    domains: ['volcengine.com', 'doubao.com', 'coze.cn', 'coze.com'],
    keywords: ['火山引擎', 'volcengine', '豆包', 'doubao', '字节', 'coze', '扣子'],
    shapes: [
      { tag: 'polygon', points: '12,4 19.5,18.5 4.5,18.5', fill: '#ef4444' },
      { tag: 'polygon', points: '12,9.5 16.5,18.5 7.5,18.5', fill: '#3b82f6' },
    ],
  },
  {
    id: 'minimax',
    label: 'MiniMax / 海螺',
    color: '#e11d48',
    bg: '#fff1f2',
    domains: ['minimaxi.com', 'hailuoai.com', 'minimax.io'],
    keywords: ['minimax', '海螺'],
    shapes: [
      { tag: 'path', d: 'M5 17V7.5L9.5 13.5L12 9.5L14.5 13.5L19 7.5V17', stroke: '#e11d48', strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
    ],
  },
  {
    id: 'baidu',
    label: '百度千帆 / 文心',
    color: '#2932e1',
    bg: '#eef2ff',
    domains: ['qianfan.baidubce.com', 'cloud.baidu.com', 'yiyan.baidu.com', 'baidu.com'],
    keywords: ['百度', '千帆', '文心', 'baidu', 'qianfan'],
    shapes: [
      { tag: 'circle', cx: 8, cy: 8.5, r: 1.8, fill: '#2932e1' },
      { tag: 'circle', cx: 12, cy: 6.5, r: 1.8, fill: '#2932e1' },
      { tag: 'circle', cx: 16, cy: 8.5, r: 1.8, fill: '#2932e1' },
      { tag: 'path', d: 'M7.5 14.5C7.5 12 16.5 12 16.5 14.5C16.5 17.5 14 18.8 12 18.8C10 18.8 7.5 17.5 7.5 14.5Z', fill: '#e11d48' },
    ],
  },
  {
    id: 'qwen',
    label: '阿里云 / 通义千问',
    color: '#ff6a00',
    bg: '#fff7ed',
    domains: ['aliyun.com', 'bailian.console.aliyun.com', 'dashscope.aliyun.com', 'alibabacloud.com', 'tongyi.aliyun.com', 'qwen.ai'],
    keywords: ['阿里云', '通义', '百炼', 'dashscope', 'aliyun', 'alibaba', 'qwen'],
    shapes: [
      { tag: 'path', d: 'M4.5 9.5H8L9.5 14.5H14.5L16 9.5H19.5', stroke: '#ff6a00', strokeWidth: 2.3, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
      { tag: 'rect', x: 9.5, y: 7.5, width: 5, height: 3, rx: 1, fill: '#ff6a00' },
    ],
  },
  {
    id: 'tencent',
    label: '腾讯云 / 混元',
    color: '#0052d9',
    bg: '#eff6ff',
    domains: ['cloud.tencent.com', 'hunyuan.tencent.com', 'tencent.com'],
    keywords: ['腾讯云', '混元', 'hunyuan', 'tencent'],
    shapes: [
      { tag: 'path', d: 'M7.5 16.5H17C18.9 16.5 20 15 20 13.3C20 11.7 18.8 10.4 17.2 10.2C16.7 7.7 14.5 6 11.8 6C9.1 6 6.9 7.9 6.6 10.5C5.1 10.9 4 12.1 4 13.7C4 15.3 5.5 16.5 7.5 16.5Z', fill: '#0052d9' },
    ],
  },
  {
    id: 'huawei',
    label: '华为云',
    color: '#cf0a2c',
    bg: '#fff1f2',
    domains: ['huaweicloud.com', 'huawei.com'],
    keywords: ['华为云', 'huawei'],
    shapes: [
      { tag: 'path', d: 'M12 16L7.5 7.5C9.5 6.5 11.2 8 12 12C12.8 8 14.5 6.5 16.5 7.5L12 16Z', fill: '#cf0a2c' },
      { tag: 'path', d: 'M12 16L4.5 12C5.2 10.2 7 10 10.5 13.5', stroke: '#cf0a2c', strokeWidth: 2, strokeLinecap: 'round', fill: 'none' },
      { tag: 'path', d: 'M12 16L19.5 12C18.8 10.2 17 10 13.5 13.5', stroke: '#cf0a2c', strokeWidth: 2, strokeLinecap: 'round', fill: 'none' },
    ],
  },
  {
    id: 'stepfun',
    label: '阶跃星辰 StepFun',
    color: '#0ea5e9',
    bg: '#f0f9ff',
    domains: ['stepfun.com'],
    keywords: ['stepfun', '阶跃星辰', '阶跃'],
    shapes: [
      { tag: 'path', d: 'M5 17H10V12H15V7H19.5', stroke: '#0ea5e9', strokeWidth: 2.6, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
    ],
  },
  {
    id: 'iflytek',
    label: '讯飞星火',
    color: '#0284c7',
    bg: '#f0f9ff',
    domains: ['xfyun.cn', 'xinghuo.xfyun.cn'],
    keywords: ['讯飞', '星火', 'xfyun', 'iflytek'],
    shapes: [
      { tag: 'polygon', points: '12,4 14.2,9.8 20,12 14.2,14.2 12,20 9.8,14.2 4,12 9.8,9.8', fill: '#0284c7' },
    ],
  },
  {
    id: 'oracle',
    label: 'Oracle Cloud',
    color: '#c74634',
    bg: '#fef2f2',
    domains: ['oracle.com', 'cloud.oracle.com'],
    keywords: ['oracle', '甲骨文', 'oci'],
    shapes: [
      { tag: 'rect', x: 3.5, y: 8, width: 17, height: 8, rx: 4, stroke: '#c74634', strokeWidth: 2.8, fill: 'none' },
    ],
  },
  {
    id: 'cloudflare',
    label: 'Cloudflare',
    color: '#f38020',
    bg: '#fff7ed',
    domains: ['cloudflare.com', 'workers.cloudflare.com', 'dash.cloudflare.com'],
    keywords: ['cloudflare', 'workers'],
    shapes: [
      { tag: 'path', d: 'M6.8 16.5H17.6C19.1 16.5 20.2 15.3 20.2 13.8C20.2 12.4 19.1 11.3 17.7 11.2C17.2 8.7 15 7 12.3 7C9.9 7 7.8 8.6 7.1 10.9C5.3 11.2 4 12.5 4 14.1C4 15.5 5.3 16.5 6.8 16.5Z', fill: '#f38020' },
      { tag: 'circle', cx: 17.5, cy: 13.8, r: 1.5, fill: '#facc15' },
    ],
  },
  {
    id: 'aws',
    label: 'AWS',
    color: '#ff9900',
    bg: '#fffbeb',
    domains: ['aws.amazon.com', 'console.aws.amazon.com'],
    keywords: ['aws', 'amazon'],
    shapes: [
      { tag: 'path', d: 'M5.5 14C9.5 17.2 14.5 17.2 18.5 14', stroke: '#ff9900', strokeWidth: 2.5, strokeLinecap: 'round', fill: 'none' },
      { tag: 'path', d: 'M16.5 13L19 14L17.6 16.5', stroke: '#ff9900', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
      { tag: 'path', d: 'M7 11L9 6.5L11 11M13.5 6.5L14.8 11L16 7.5L17.2 11L18.5 6.5', stroke: '#1e293b', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
    ],
  },
  {
    id: 'azure',
    label: 'Microsoft Azure',
    color: '#0078d4',
    bg: '#eff6ff',
    domains: ['azure.microsoft.com', 'portal.azure.com', 'microsoft.com'],
    keywords: ['azure', 'microsoft', '微软'],
    shapes: [
      { tag: 'polygon', points: '11,4.5 4.5,18.5 9.5,18.5 13,10', fill: '#38bdf8' },
      { tag: 'polygon', points: '12.5,6 19.5,18.5 11.5,18.5 14.8,15', fill: '#0078d4' },
    ],
  },
  {
    id: 'vercel',
    label: 'Vercel',
    color: '#09090b',
    bg: '#f4f4f5',
    domains: ['vercel.com'],
    keywords: ['vercel'],
    shapes: [{ tag: 'polygon', points: '12,4.5 20,18.5 4,18.5', fill: '#09090b' }],
  },
  {
    id: 'supabase',
    label: 'Supabase',
    color: '#3ecf8e',
    bg: '#ecfdf5',
    domains: ['supabase.com'],
    keywords: ['supabase'],
    shapes: [
      { tag: 'polygon', points: '13,3.5 6,13.5 12,13.5 11,20.5 18,10.5 12,10.5', fill: '#3ecf8e' },
    ],
  },
  {
    id: 'digitalocean',
    label: 'DigitalOcean',
    color: '#0080ff',
    bg: '#eff6ff',
    domains: ['digitalocean.com'],
    keywords: ['digitalocean'],
    shapes: [
      { tag: 'path', d: 'M12 5A7 7 0 1 1 5 12', stroke: '#0080ff', strokeWidth: 3, strokeLinecap: 'round', fill: 'none' },
      { tag: 'rect', x: 5.5, y: 14, width: 3.2, height: 3.2, fill: '#0080ff' },
    ],
  },
  {
    id: 'hetzner',
    label: 'Hetzner',
    color: '#d50c2d',
    bg: '#fff1f2',
    domains: ['hetzner.com', 'hetzner.cloud'],
    keywords: ['hetzner'],
    shapes: [
      { tag: 'rect', x: 5, y: 5, width: 14, height: 14, rx: 3, fill: '#d50c2d' },
      { tag: 'path', d: 'M8.5 8V16M15.5 8V16M8.5 12H15.5', stroke: '#ffffff', strokeWidth: 2.2, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'fly',
    label: 'Fly.io',
    color: '#7c3aed',
    bg: '#f5f3ff',
    domains: ['fly.io'],
    keywords: ['fly.io'],
    shapes: [
      { tag: 'circle', cx: 12, cy: 11, r: 5.5, fill: '#7c3aed' },
      { tag: 'polygon', points: '12,19 9.5,15.5 14.5,15.5', fill: '#7c3aed' },
      { tag: 'circle', cx: 12, cy: 11, r: 2, fill: '#ffffff' },
    ],
  },
  {
    id: 'netlify',
    label: 'Netlify',
    color: '#00ad9f',
    bg: '#f0fdfa',
    domains: ['netlify.com'],
    keywords: ['netlify'],
    shapes: [
      { tag: 'polygon', points: '12,4 20,12 12,20 4,12', fill: '#00ad9f' },
      { tag: 'path', d: 'M8 12H16M12 8V16', stroke: '#ffffff', strokeWidth: 1.8, strokeLinecap: 'round' },
    ],
  },
  {
    id: 'neon',
    label: 'Neon DB',
    color: '#00e599',
    bg: '#ecfdf5',
    domains: ['neon.tech'],
    keywords: ['neon'],
    shapes: [
      { tag: 'rect', x: 5, y: 5, width: 14, height: 14, rx: 3.5, stroke: '#059669', strokeWidth: 2, fill: '#d1fae5' },
      { tag: 'path', d: 'M8.5 15.5V8.5L15.5 15.5V8.5', stroke: '#059669', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' },
    ],
  },
  {
    id: 'railway',
    label: 'Railway',
    color: '#111827',
    bg: '#f4f4f5',
    domains: ['railway.app', 'railway.com'],
    keywords: ['railway'],
    shapes: [
      { tag: 'rect', x: 6, y: 6, width: 12, height: 10, rx: 3, stroke: '#111827', strokeWidth: 2, fill: 'none' },
      { tag: 'path', d: 'M7 18.5H17', stroke: '#111827', strokeWidth: 2, strokeLinecap: 'round' },
      { tag: 'circle', cx: 9.5, cy: 11.5, r: 1, fill: '#111827' },
      { tag: 'circle', cx: 14.5, cy: 11.5, r: 1, fill: '#111827' },
    ],
  },
  {
    id: 'render',
    label: 'Render',
    color: '#4f46e5',
    bg: '#eef2ff',
    domains: ['render.com'],
    keywords: ['render'],
    shapes: [
      { tag: 'circle', cx: 10.5, cy: 10.5, r: 4.5, fill: '#4f46e5' },
      { tag: 'rect', x: 10.5, y: 10.5, width: 8, height: 8, rx: 1.5, fill: '#818cf8' },
    ],
  },
];

const FALLBACK_PALETTES = [
  { bg: '#ecfdf5', fg: '#166534', ring: '#86efac' },
  { bg: '#eef2ff', fg: '#3730a3', ring: '#a5b4fc' },
  { bg: '#fff7ed', fg: '#9a3412', ring: '#fdba74' },
  { bg: '#fef3c7', fg: '#92400e', ring: '#fcd34d' },
  { bg: '#f0fdfa', fg: '#115e59', ring: '#5eead4' },
  { bg: '#fdf2f8', fg: '#9d174d', ring: '#f9a8d4' },
  { bg: '#f0f9ff', fg: '#075985', ring: '#7dd3fc' },
  { bg: '#f5f3ff', fg: '#5b21b6', ring: '#c4b5fd' },
];

export function extractHostname(url?: string): string {
  const raw = String(url ?? '').trim();
  if (!raw || !/^https?:\/\//i.test(raw)) return '';
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function matchesKeyword(haystack: string, keyword: string): boolean {
  if (!haystack || !keyword) return false;
  const low = haystack.toLowerCase();
  const kw = keyword.toLowerCase();
  if (/^[a-z0-9. ]+$/.test(kw) && kw.length <= 3) {
    const re = new RegExp(`(^|[^a-z0-9])${kw.replace('.', '\\.')}([^a-z0-9]|$)`);
    return re.test(low);
  }
  return low.includes(kw);
}

export function matchBuiltinVendor(
  vendor?: string,
  title?: string,
  url?: string
): BuiltinVendorIcon | null {
  const host = extractHostname(url);
  if (host) {
    for (const item of BUILTIN_VENDOR_ICONS) {
      if (item.domains.some((d) => host === d || host.endsWith(`.${d}`))) {
        return item;
      }
    }
  }

  const cleanVendor = String(vendor ?? '').trim();
  if (cleanVendor) {
    for (const item of BUILTIN_VENDOR_ICONS) {
      if (item.keywords.some((kw) => matchesKeyword(cleanVendor, kw))) {
        return item;
      }
    }
  }

  const cleanTitle = String(title ?? '').trim();
  if (cleanTitle) {
    for (const item of BUILTIN_VENDOR_ICONS) {
      if (item.keywords.some((kw) => matchesKeyword(cleanTitle, kw))) {
        return item;
      }
    }
  }

  return null;
}

export function buildFaviconFallbackUrl(
  url?: string,
  navIconByHost?: Map<string, string>
): string | null {
  const host = extractHostname(url);
  if (!host || !host.includes('.')) return null;
  const navIcon = navIconByHost?.get(host);
  if (navIcon) return navIcon;
  return `https://${host}/favicon.ico`;
}

export function getDeterministicBrandColor(name: string): {
  bg: string;
  fg: string;
  ring: string;
} {
  const s = String(name || 'L').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < s.length; i += 1) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PALETTES[hash % FALLBACK_PALETTES.length];
}
