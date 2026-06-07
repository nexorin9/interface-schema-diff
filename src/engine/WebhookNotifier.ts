/**
 * Webhook 告警集成模块
 * 当比对发现高置信度差异时，自动 POST 到指定 Webhook URL
 * 支持钉钉/企微/飞书机器人
 */

import * as https from 'https';
import * as http from 'http';
import { URL } from 'url';
import { DiffResult, DiffEntry, DiffConfidence, DiffType } from './IDiffResult';

/** Webhook 触发条件 */
export enum WebhookTriggerCondition {
  /** 仅高置信度差异 */
  HIGH_CONFIDENCE_ONLY = 'high-confidence-only',
  /** 任意差异 */
  ANY_DIFF = 'any-diff',
  /** 仅特定类型差异 */
  SPECIFIC_TYPES = 'specific-types',
}

/** Webhook 消息模板类型 */
export type WebhookMessageTemplate = 'dingtalk' | 'wecom' | 'feishu' | 'generic';

/** Webhook 配置 */
export interface WebhookConfig {
  /** Webhook URL */
  url: string;
  /** 触发条件 */
  triggerCondition: WebhookTriggerCondition;
  /** 消息模板 */
  messageTemplate: WebhookMessageTemplate;
  /** 是否启用 */
  enabled: boolean;
  /** 特定差异类型（当 triggerCondition 为 SPECIFIC_TYPES 时） */
  specificDiffTypes?: DiffType[];
  /** 超时时间（毫秒） */
  timeout?: number;
  /** 重试次数 */
  maxRetries?: number;
  /** 自定义请求头 */
  headers?: Record<string, string>;
}

/** Webhook 消息载荷 */
export interface WebhookPayload {
  /** 消息类型 */
  msgtype: string;
  /** 文本内容 */
  text?: {
    content: string;
  };
  /** Markdown 内容 */
  markdown?: {
    content: string;
    text?: string;
  };
}

/** Webhook 发送结果 */
export interface WebhookSendResult {
  /** 是否成功 */
  success: boolean;
  /** 状态码 */
  statusCode?: number;
  /** 响应内容 */
  response?: string;
  /** 错误信息 */
  error?: string;
  /** 发送时间 */
  timestamp: string;
  /** 关联的差异数 */
  diffCount: number;
}

/** Webhook 通知器选项 */
export interface WebhookNotifierOptions {
  /** Webhook 配置列表 */
  webhooks?: WebhookConfig[];
  /** 默认超时时间（毫秒） */
  defaultTimeout?: number;
  /** 默认重试次数 */
  defaultMaxRetries?: number;
}

/** 差异类型中文标签 */
const DIFF_TYPE_LABELS: Record<DiffType, string> = {
  [DiffType.CODE_MISMATCH]: '编码差异',
  [DiffType.MISSING_IN_SYSTEM]: '字段缺失',
  [DiffType.EXTRA_IN_SYSTEM]: '字段多余',
  [DiffType.AMBIGUOUS_MAPPING]: '映射歧义',
  [DiffType.VALUE_DOMAIN_MISMATCH]: '值域差异',
  [DiffType.TYPE_MISMATCH]: '类型差异',
};

/** 置信度中文标签 */
const CONFIDENCE_LABELS: Record<DiffConfidence, string> = {
  [DiffConfidence.HIGH]: '高置信度',
  [DiffConfidence.MEDIUM]: '中置信度',
  [DiffConfidence.LOW]: '低置信度',
};

/**
 * Webhook 告警通知器
 * 支持钉钉、企微、飞书机器人
 */
export class WebhookNotifier {
  private webhooks: WebhookConfig[];
  private defaultTimeout: number;
  private defaultMaxRetries: number;

  constructor(options: WebhookNotifierOptions = {}) {
    this.webhooks = options.webhooks ?? [];
    this.defaultTimeout = options.defaultTimeout ?? 10000;
    this.defaultMaxRetries = options.defaultMaxRetries ?? 3;
  }

  /**
   * 添加 Webhook 配置
   */
  addWebhook(config: WebhookConfig): void {
    this.webhooks.push(config);
  }

  /**
   * 批量添加 Webhook 配置
   */
  addWebhooks(configs: WebhookConfig[]): void {
    this.webhooks.push(...configs);
  }

  /**
   * 清除所有 Webhook 配置
   */
  clearWebhooks(): void {
    this.webhooks = [];
  }

  /**
   * 获取当前 Webhook 配置列表
   */
  getWebhooks(): WebhookConfig[] {
    return [...this.webhooks];
  }

  /**
   * 检查差异是否满足触发条件
   */
  private shouldTrigger(config: WebhookConfig, diffs: DiffEntry[]): boolean {
    if (!config.enabled || diffs.length === 0) {
      return false;
    }

    switch (config.triggerCondition) {
      case WebhookTriggerCondition.HIGH_CONFIDENCE_ONLY:
        return diffs.some(d => d.confidence === DiffConfidence.HIGH);

      case WebhookTriggerCondition.ANY_DIFF:
        return diffs.length > 0;

      case WebhookTriggerCondition.SPECIFIC_TYPES:
        if (!config.specificDiffTypes || config.specificDiffTypes.length === 0) {
          return false;
        }
        return diffs.some(d => config.specificDiffTypes!.includes(d.diffType));

      default:
        return false;
    }
  }

  /**
   * 筛选满足触发条件的差异
   */
  private filterTriggeredDiffs(config: WebhookConfig, diffs: DiffEntry[]): DiffEntry[] {
    switch (config.triggerCondition) {
      case WebhookTriggerCondition.HIGH_CONFIDENCE_ONLY:
        return diffs.filter(d => d.confidence === DiffConfidence.HIGH);

      case WebhookTriggerCondition.ANY_DIFF:
        return diffs;

      case WebhookTriggerCondition.SPECIFIC_TYPES:
        if (!config.specificDiffTypes) {
          return [];
        }
        return diffs.filter(d => config.specificDiffTypes!.includes(d.diffType));

      default:
        return [];
    }
  }

  /**
   * 生成钉钉格式消息
   */
  private generateDingTalkMessage(diffResult: DiffResult, diffs: DiffEntry[]): WebhookPayload {
    const highConfidenceCount = diffs.filter(d => d.confidence === DiffConfidence.HIGH).length;
    const summary = diffResult.summary;

    const content = `【接口字段口径差异告警】

系统A：${diffResult.systemAId}
系统B：${diffResult.systemBId}
检测时间：${new Date(diffResult.timestamp).toLocaleString('zh-CN')}

差异统计：
- 总差异数：${summary.totalDiffs}
- 高置信度：${highConfidenceCount}
- 中置信度：${summary.mediumConfidenceCount}
- 低置信度：${summary.lowConfidenceCount}

差异类型分布：
${Object.entries(summary.byType)
  .map(([type, count]) => `- ${DIFF_TYPE_LABELS[type as DiffType] || type}：${count}`)
  .join('\n')}

详情请查看详细报告。`;

    return {
      msgtype: 'text',
      text: { content },
    };
  }

  /**
   * 生成通用格式消息
   */
  private generateGenericMessage(diffResult: DiffResult, diffs: DiffEntry[]): WebhookPayload {
    const highConfidenceCount = diffs.filter(d => d.confidence === DiffConfidence.HIGH).length;

    const content = `[Interface Schema Diff Alert]

System A: ${diffResult.systemAId}
System B: ${diffResult.systemBId}
Timestamp: ${new Date(diffResult.timestamp).toISOString()}

Summary:
- Total Diffs: ${diffResult.summary.totalDiffs}
- High Confidence: ${highConfidenceCount}
- Medium Confidence: ${diffResult.summary.mediumConfidenceCount}
- Low Confidence: ${diffResult.summary.lowConfidenceCount}

Diff Types:
${Object.entries(diffResult.summary.byType)
  .map(([type, count]) => `- ${type}: ${count}`)
  .join('\n')}`;

    return {
      msgtype: 'text',
      text: { content },
    };
  }

  /**
   * 根据模板生成消息
   */
  private generateMessage(
    config: WebhookConfig,
    diffResult: DiffResult,
    diffs: DiffEntry[]
  ): WebhookPayload {
    switch (config.messageTemplate) {
      case 'dingtalk':
        return this.generateDingTalkMessage(diffResult, diffs);
      case 'generic':
      default:
        return this.generateGenericMessage(diffResult, diffs);
    }
  }

  /**
   * 发送 HTTP POST 请求
   */
  private async postRequest(
    url: string,
    payload: WebhookPayload,
    options: {
      timeout?: number;
      headers?: Record<string, string>;
    }
  ): Promise<WebhookSendResult> {
    const timeout = options.timeout ?? this.defaultTimeout;
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers,
    };

    return new Promise(resolve => {
      const parsedUrl = new URL(url);
      const isHttps = parsedUrl.protocol === 'https:';
      const httpModule = isHttps ? https : http;

      const requestOptions = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: 'POST',
        headers,
        timeout,
      };

      const req = httpModule.request(requestOptions, res => {
        let data = '';
        res.on('data', chunk => {
          data += chunk;
        });
        res.on('end', () => {
          resolve({
            success: res.statusCode === 200 || res.statusCode === 201,
            statusCode: res.statusCode,
            response: data,
            timestamp: new Date().toISOString(),
            diffCount: 0,
          });
        });
      });

      req.on('error', error => {
        resolve({
          success: false,
          error: error.message,
          timestamp: new Date().toISOString(),
          diffCount: 0,
        });
      });

      req.on('timeout', () => {
        req.destroy();
        resolve({
          success: false,
          error: 'Request timeout',
          timestamp: new Date().toISOString(),
          diffCount: 0,
        });
      });

      req.write(JSON.stringify(payload));
      req.end();
    });
  }

  /**
   * 发送 Webhook 消息（带重试）
   */
  private async sendWithRetry(
    config: WebhookConfig,
    payload: WebhookPayload,
    maxRetries: number
  ): Promise<WebhookSendResult> {
    let lastResult: WebhookSendResult | null = null;
    const retries = maxRetries ?? config.maxRetries ?? this.defaultMaxRetries;

    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) {
        // 指数退避等待
        await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 500));
      }

      lastResult = await this.postRequest(config.url, payload, {
        timeout: config.timeout ?? this.defaultTimeout,
        headers: config.headers,
      });

      if (lastResult.success) {
        return lastResult;
      }

      // 如果是最后一次尝试，不再重试
      if (attempt === retries) {
        break;
      }
    }

    return lastResult!;
  }

  /**
   * 发送告警通知
   */
  async notify(diffResult: DiffResult): Promise<Map<string, WebhookSendResult>> {
    const results = new Map<string, WebhookSendResult>();

    for (const config of this.webhooks) {
      if (!this.shouldTrigger(config, diffResult.diffs)) {
        continue;
      }

      const triggeredDiffs = this.filterTriggeredDiffs(config, diffResult.diffs);
      const payload = this.generateMessage(config, diffResult, triggeredDiffs);

      const result = await this.sendWithRetry(
        config,
        payload,
        config.maxRetries ?? this.defaultMaxRetries
      );
      result.diffCount = triggeredDiffs.length;

      results.set(config.url, result);
    }

    return results;
  }

  /**
   * 通知单个 Webhook
   */
  async notifyWebhook(
    webhookUrl: string,
    diffResult: DiffResult,
    diffs?: DiffEntry[]
  ): Promise<WebhookSendResult> {
    const webhook = this.webhooks.find(w => w.url === webhookUrl);
    if (!webhook) {
      return {
        success: false,
        error: 'Webhook not found in configuration',
        timestamp: new Date().toISOString(),
        diffCount: 0,
      };
    }

    const targetDiffs = diffs ?? diffResult.diffs;
    if (!this.shouldTrigger(webhook, targetDiffs)) {
      return {
        success: false,
        error: 'Trigger condition not met',
        timestamp: new Date().toISOString(),
        diffCount: 0,
      };
    }

    const triggeredDiffs = this.filterTriggeredDiffs(webhook, targetDiffs);
    const payload = this.generateMessage(webhook, diffResult, triggeredDiffs);

    const result = await this.sendWithRetry(
      webhook,
      payload,
      webhook.maxRetries ?? this.defaultMaxRetries
    );
    result.diffCount = triggeredDiffs.length;

    return result;
  }

  /**
   *验证 Webhook 配置
   */
  validateConfig(config: WebhookConfig): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!config.url || config.url.trim() === '') {
      errors.push('Webhook URL 不能为空');
    } else {
      try {
        const parsedUrl = new URL(config.url);
        if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
          errors.push('Webhook URL 必须以 http:// 或 https:// 开头');
        }
      } catch {
        errors.push('Webhook URL 格式无效');
      }
    }

    if (!config.triggerCondition) {
      errors.push('触发条件不能为空');
    }

    if (!config.messageTemplate) {
      errors.push('消息模板不能为空');
    }

    if (config.timeout !== undefined && config.timeout <= 0) {
      errors.push('超时时间必须大于 0');
    }

    if (config.maxRetries !== undefined && (config.maxRetries < 0 || config.maxRetries > 10)) {
      errors.push('重试次数必须在 0-10 之间');
    }

    if (config.triggerCondition === WebhookTriggerCondition.SPECIFIC_TYPES) {
      if (!config.specificDiffTypes || config.specificDiffTypes.length === 0) {
        errors.push('特定类型触发条件需要指定 specificDiffTypes');
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * 获取当前选项
   */
  getOptions(): Readonly<WebhookNotifierOptions> {
    return {
      webhooks: [...this.webhooks],
      defaultTimeout: this.defaultTimeout,
      defaultMaxRetries: this.defaultMaxRetries,
    };
  }
}

/**
 * 创建 Webhook 通知器实例（快捷函数）
 */
export function createWebhookNotifier(options?: WebhookNotifierOptions): WebhookNotifier {
  return new WebhookNotifier(options);
}
