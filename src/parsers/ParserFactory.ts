/**
 * 报文解析器工厂
 * 根据报文内容自动识别格式（HL7/XML/JSON），调用对应解析器
 */

import { HL7Parser } from './HL7Parser';
import { XMLParser } from './XMLParser';
import { JSONParser } from './JSONParser';
import { ParsedMessage, MessageFormatType, ParserOptions, ParseResult } from './IParser';

/** HL7 消息特征（MSH 段开头，MSH 后紧跟字段分隔符 |） */
const HL7_MSH_PATTERN = /^MSH\|/;

/** XML 消息特征 */
const XML_PATTERN = /^\s*<\?xml|^\s*<[a-zA-Z_]/;

/** JSON 消息特征 */
const JSON_PATTERN = /^\s*[{\[]/;

/** 解析器缓存（避免重复创建） */
const hl7ParserCache = new Map<string, HL7Parser>();
const xmlParserCache = new Map<string, XMLParser>();
const jsonParserCache = new Map<string, JSONParser>();

/**
 * 获取 HL7 解析器实例
 */
function getHL7Parser(options?: ParserOptions): HL7Parser {
  const cacheKey = JSON.stringify(options || {});
  if (hl7ParserCache.has(cacheKey)) {
    return hl7ParserCache.get(cacheKey)!;
  }
  const parser = new HL7Parser({
    continueOnError: options?.continueOnError ?? true,
    validateMSH: true,
  });
  hl7ParserCache.set(cacheKey, parser);
  return parser;
}

/**
 * 获取 XML 解析器实例
 */
function getXMLParser(options?: ParserOptions): XMLParser {
  const cacheKey = JSON.stringify(options || {});
  if (xmlParserCache.has(cacheKey)) {
    return xmlParserCache.get(cacheKey)!;
  }
  const parser = new XMLParser({
    continueOnError: options?.continueOnError ?? true,
    validateRequired: options?.validateRequired ?? false,
  });
  xmlParserCache.set(cacheKey, parser);
  return parser;
}

/**
 * 获取 JSON 解析器实例
 */
function getJSONParser(options?: ParserOptions): JSONParser {
  const cacheKey = JSON.stringify(options || {});
  if (jsonParserCache.has(cacheKey)) {
    return jsonParserCache.get(cacheKey)!;
  }
  const parser = new JSONParser({
    continueOnError: options?.continueOnError ?? true,
    validateRequired: options?.validateRequired ?? false,
    fhirMode: true,
  });
  jsonParserCache.set(cacheKey, parser);
  return parser;
}

/**
 * 检测报文格式
 * @param rawMessage 原始报文字符串
 * @returns 格式类型
 */
export function detectFormat(rawMessage: string): MessageFormatType {
  if (!rawMessage || rawMessage.trim().length === 0) {
    return MessageFormatType.UNKNOWN;
  }

  const trimmed = rawMessage.trim();

  // 检测 HL7（以 MSH 开头）
  if (HL7_MSH_PATTERN.test(trimmed)) {
    return MessageFormatType.HL7;
  }

  // 检测 XML
  if (XML_PATTERN.test(trimmed)) {
    return MessageFormatType.XML;
  }

  // 检测 JSON
  if (JSON_PATTERN.test(trimmed)) {
    return MessageFormatType.JSON;
  }

  return MessageFormatType.UNKNOWN;
}

/**
 * 将 HL7 解析结果转换为统一格式
 */
function convertHL7ToParsed(
  HL7Message: ReturnType<HL7Parser['parse']>,
  rawMessage: string
): ParsedMessage {
  // 将 Map<string, string[]> 转换为 Map<string, string>
  const rawFields = new Map<string, string>();
  HL7Message.rawSegments.forEach((value, key) => {
    rawFields.set(key, value.join('\n'));
  });

  return {
    rawMessage,
    formatType: MessageFormatType.HL7,
    messageType: HL7Message.messageType,
    messageId: HL7Message.messageControlId,
    timestamp: HL7Message.timestamp,
    patientId: HL7Message.pid?.patientId || '',
    patientName: HL7Message.pid?.patientName || '',
    orderIds: HL7Message.obrList.map(obr => obr.placerOrderNumber).filter(s => s),
    testCodes: HL7Message.obxList.map(obx => obx.observationIdentifier).filter(s => s),
    resultValues: HL7Message.obxList.map(obx => obx.observationValue).filter(s => s),
    resultUnits: HL7Message.obxList.map(obx => obx.units).filter(s => s),
    referenceRanges: HL7Message.obxList.map(obx => obx.referenceRange).filter(s => s),
    abnormalFlags: HL7Message.obxList.map(obx => obx.abnormalFlags).filter(s => s),
    isValid: HL7Message.isValid,
    errors: HL7Message.errors,
    warnings: HL7Message.warnings,
    rawFields,
    formatSpecificData: HL7Message,
  };
}

/**
 * 将 XML 解析结果转换为统一格式
 */
function convertXMLToParsed(
  XMLMessage: ReturnType<XMLParser['parseSync']>,
  rawMessage: string
): ParsedMessage {
  // 对于简单 XML 结构，也检查根级别的字段
  const rawFields = XMLMessage.rawFields;

  // 如果没有通过结构化解析获得患者信息，尝试从 rawFields 获取
  const patientId = XMLMessage.patient?.patientId || rawFields.get('patientId') || '';
  const patientName = XMLMessage.patient?.patientName || rawFields.get('patientName') || '';

  // 如果没有通过结构化解析获得订单信息，尝试从 rawFields 获取
  const orderIds =
    XMLMessage.orders.length > 0
      ? XMLMessage.orders.map(o => o.orderId).filter(s => s)
      : [rawFields.get('orderId'), rawFields.get('OrderID')].filter((s): s is string => Boolean(s));

  // 如果没有通过结构化解析获得检验项目信息，尝试从 rawFields 获取
  const testCodes =
    XMLMessage.results.length > 0
      ? XMLMessage.results.map(r => r.testCode).filter(s => s)
      : [rawFields.get('testCode'), rawFields.get('TestCode')].filter((s): s is string =>
          Boolean(s)
        );

  // 如果没有通过结构化解析获得结果信息，尝试从 rawFields 获取
  const resultValues =
    XMLMessage.results.length > 0
      ? XMLMessage.results.map(r => r.resultValue).filter(s => s)
      : [rawFields.get('resultValue'), rawFields.get('ResultValue')].filter((s): s is string =>
          Boolean(s)
        );

  // 获取 messageId（如果结构化解析没有，尝试从 rawFields 获取）
  const messageId =
    XMLMessage.messageId || rawFields.get('messageId') || rawFields.get('MessageID') || '';

  return {
    rawMessage,
    formatType: MessageFormatType.XML,
    messageType: XMLMessage.messageType,
    messageId,
    timestamp: XMLMessage.timestamp,
    patientId,
    patientName,
    orderIds,
    testCodes,
    resultValues,
    resultUnits: XMLMessage.results.map(r => r.resultUnit).filter(s => s),
    referenceRanges: XMLMessage.results.map(r => r.referenceRange).filter(s => s),
    abnormalFlags: XMLMessage.results.map(r => r.abnormalFlag).filter(s => s),
    isValid: XMLMessage.isValid,
    errors: XMLMessage.errors,
    warnings: XMLMessage.warnings,
    rawFields: XMLMessage.rawFields,
    formatSpecificData: XMLMessage,
  };
}

/**
 * 将 JSON 解析结果转换为统一格式
 */
function convertJSONToParsed(
  JSONMessage: ReturnType<JSONParser['parse']>,
  rawMessage: string
): ParsedMessage {
  // 对于简单 JSON 结构，也检查根级别的字段
  const rawFields = JSONMessage.rawFields;

  // 如果没有通过结构化解析获得患者信息，尝试从 rawFields 获取
  const patientId = JSONMessage.patient?.patientId || rawFields.get('patientId') || '';
  const patientName = JSONMessage.patient?.patientName || rawFields.get('patientName') || '';

  // 如果没有通过结构化解析获得订单信息，尝试从 rawFields 获取
  const orderIds =
    JSONMessage.orders.length > 0
      ? JSONMessage.orders.map(o => o.orderId).filter(s => s)
      : [rawFields.get('orderId'), rawFields.get('orderId')].filter(
          (s): s is string => s !== undefined
        );

  // 如果没有通过结构化解析获得检验项目信息，尝试从 rawFields 获取
  const testCodes =
    JSONMessage.results.length > 0
      ? JSONMessage.results.map(r => r.testCode).filter(s => s)
      : [rawFields.get('testCode'), rawFields.get('code')].filter(
          (s): s is string => s !== undefined
        );

  // 如果没有通过结构化解析获得结果信息，尝试从 rawFields 获取
  const resultValues =
    JSONMessage.results.length > 0
      ? JSONMessage.results.map(r => r.resultValue).filter(s => s)
      : [rawFields.get('resultValue'), rawFields.get('value')].filter(
          (s): s is string => s !== undefined
        );

  // 获取 messageId（如果结构化解析没有，尝试从 rawFields 获取）
  const messageId =
    JSONMessage.messageId || rawFields.get('id') || rawFields.get('messageId') || '';

  return {
    rawMessage,
    formatType: MessageFormatType.JSON,
    messageType: JSONMessage.messageType,
    messageId,
    timestamp: JSONMessage.timestamp,
    patientId,
    patientName,
    orderIds,
    testCodes,
    resultValues,
    resultUnits: JSONMessage.results.map(r => r.resultUnit).filter(s => s),
    referenceRanges: JSONMessage.results.map(r => r.referenceRange).filter(s => s),
    abnormalFlags: JSONMessage.results.map(r => r.abnormalFlag).filter(s => s),
    isValid: JSONMessage.isValid,
    errors: JSONMessage.errors,
    warnings: JSONMessage.warnings,
    rawFields: JSONMessage.rawFields,
    formatSpecificData: JSONMessage,
  };
}

/**
 * 解析报文（自动检测格式）
 * @param rawMessage 原始报文字符串
 * @param options 解析器选项
 * @returns 解析结果
 */
export function parse(rawMessage: string, options?: ParserOptions): ParseResult {
  const formatType = detectFormat(rawMessage);

  if (formatType === MessageFormatType.UNKNOWN) {
    return {
      success: false,
      error: '无法识别报文格式，请确保报文是 HL7、XML 或 JSON 格式',
    };
  }

  try {
    let message: ParsedMessage;

    switch (formatType) {
      case MessageFormatType.HL7: {
        const parser = getHL7Parser(options);
        const hl7Msg = parser.parse(rawMessage);
        message = convertHL7ToParsed(hl7Msg, rawMessage);
        break;
      }
      case MessageFormatType.XML: {
        const parser = getXMLParser(options);
        const xmlMsg = parser.parseSync(rawMessage);
        message = convertXMLToParsed(xmlMsg, rawMessage);
        break;
      }
      case MessageFormatType.JSON: {
        const parser = getJSONParser(options);
        const jsonMsg = parser.parse(rawMessage);
        message = convertJSONToParsed(jsonMsg, rawMessage);
        break;
      }
      default:
        throw new Error('未知的格式类型');
    }

    const parserName = getParserName(formatType);
    return {
      success: message.isValid,
      message,
      parserName,
      error: message.errors.length > 0 ? message.errors.join('; ') : undefined,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      error: `解析失败: ${errorMsg}`,
      parserName: getParserName(formatType),
    };
  }
}

/**
 * 解析报文（同步版本）
 * @param rawMessage 原始报文字符串
 * @param options 解析器选项
 * @returns 解析后的消息
 */
export function parseSync(rawMessage: string, options?: ParserOptions): ParsedMessage {
  const formatType = detectFormat(rawMessage);

  if (formatType === MessageFormatType.UNKNOWN) {
    return createErrorParsedMessage(rawMessage, '无法识别报文格式');
  }

  try {
    switch (formatType) {
      case MessageFormatType.HL7: {
        const parser = getHL7Parser(options);
        return convertHL7ToParsed(parser.parse(rawMessage), rawMessage);
      }
      case MessageFormatType.XML: {
        const parser = getXMLParser(options);
        return convertXMLToParsed(parser.parseSync(rawMessage), rawMessage);
      }
      case MessageFormatType.JSON: {
        const parser = getJSONParser(options);
        return convertJSONToParsed(parser.parse(rawMessage), rawMessage);
      }
      default:
        throw new Error('未知的格式类型');
    }
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    return createErrorParsedMessage(rawMessage, errorMsg);
  }
}

/**
 * 获取解析器名称
 */
function getParserName(formatType: MessageFormatType): string {
  switch (formatType) {
    case MessageFormatType.HL7:
      return 'HL7Parser';
    case MessageFormatType.XML:
      return 'XMLParser';
    case MessageFormatType.JSON:
      return 'JSONParser';
    default:
      return 'UnknownParser';
  }
}

/**
 * 创建错误格式的 ParsedMessage
 */
function createErrorParsedMessage(rawMessage: string, error: string): ParsedMessage {
  return {
    rawMessage,
    formatType: MessageFormatType.UNKNOWN,
    messageType: '',
    messageId: '',
    timestamp: '',
    patientId: '',
    patientName: '',
    orderIds: [],
    testCodes: [],
    resultValues: [],
    resultUnits: [],
    referenceRanges: [],
    abnormalFlags: [],
    isValid: false,
    errors: [error],
    warnings: [],
    rawFields: new Map(),
  };
}

/**
 * 清除解析器缓存
 */
export function clearCache(): void {
  hl7ParserCache.clear();
  xmlParserCache.clear();
  jsonParserCache.clear();
}

/**
 * 创建 ParserFactory 实例（用于链式调用）
 */
export class ParserFactory {
  private options: ParserOptions;

  constructor(options?: ParserOptions) {
    this.options = options || {};
  }

  /**
   * 解析报文（自动检测格式）
   */
  parse(rawMessage: string): ParseResult {
    return parse(rawMessage, this.options);
  }

  /**
   * 解析报文（同步版本）
   */
  parseSync(rawMessage: string): ParsedMessage {
    return parseSync(rawMessage, this.options);
  }

  /**
   * 检测报文格式
   */
  detectFormat(rawMessage: string): MessageFormatType {
    return detectFormat(rawMessage);
  }

  /**
   * 清除缓存
   */
  clearCache(): void {
    hl7ParserCache.clear();
    xmlParserCache.clear();
    jsonParserCache.clear();
  }
}
