/**
 * 设备同步的失败分类与重试策略（纯函数，便于测试）。
 * 目标：把"配对码过期 / 码不对 / 次数过多 / 手机还没连 / 网络不通 / 超时"分开，
 * 让界面给出一句能照着做的提示，而不是笼统的"同步失败"。
 */

export type SyncErrorKind =
  | 'expired'
  | 'wrong-code'
  | 'too-many-attempts'
  | 'not-joined'
  | 'network'
  | 'timeout'
  | 'unknown';

export type SyncErrorInfo = {
  kind: SyncErrorKind;
  /** 给用户看的下一步建议 */
  hint: string;
  /** 是否值得自动重试（网络类才重试，配对码类重试没意义） */
  retryable: boolean;
};

/** 根据 HTTP 状态码 + 服务端文案判断失败类型。 */
export function classifySyncError(input: { status?: number; message?: string }): SyncErrorInfo {
  const status = input.status;
  const message = input.message ?? '';
  if (status === 410 || message.includes('已过期')) {
    return { kind: 'expired', hint: '配对码已过期：请在电脑上重新生成一个，再在手机上输入。', retryable: false };
  }
  if (status === 403 || message.includes('配对码不正确')) {
    return { kind: 'wrong-code', hint: '配对码不对：核对电脑上显示的 6 位数字，注意不要输错。', retryable: false };
  }
  if (status === 429 || message.includes('次数过多')) {
    return { kind: 'too-many-attempts', hint: '输错次数过多，配对码已失效：让电脑重新生成一个配对码。', retryable: false };
  }
  if (status === 409 || message.includes('还没有连上来')) {
    return { kind: 'not-joined', hint: '手机还没连上：先在手机上完成合并，电脑这边会自动继续。', retryable: true };
  }
  if (message.includes('超时')) {
    return { kind: 'timeout', hint: '连接超时：确认手机和电脑在同一 Wi-Fi，然后重试一次。', retryable: true };
  }
  if (message.includes('连不上') || message.includes('网络') || message.includes('fetch') || status === undefined) {
    return { kind: 'network', hint: '连不上电脑：确认地址正确、电脑端配对码还在有效期、两台设备在同一 Wi-Fi（校园网可能隔离设备，可开热点或用数据包）。', retryable: true };
  }
  return { kind: 'unknown', hint: '同步没有完成：重试一次；仍失败就用「数据包」导入导出。', retryable: true };
}

const DELAYS = [800, 1600, 3200, 4800];

/** 第 attempt 次重试前的等待时间（attempt 从 1 开始），上限 5 秒。 */
export function retryDelay(attempt: number): number {
  if (!Number.isFinite(attempt) || attempt < 1) return DELAYS[0];
  return DELAYS[Math.min(DELAYS.length, Math.ceil(attempt)) - 1];
}

/** 配对码剩余有效秒数（没有过期时间或已过期都返回 0）。 */
export function remainingSeconds(expiresAt?: string, now = Date.now()): number {
  if (!expiresAt) return 0;
  const at = Date.parse(expiresAt);
  if (Number.isNaN(at)) return 0;
  return Math.max(0, Math.ceil((at - now) / 1000));
}

/** 把秒数格式化成 4:59 这样的倒计时文案。 */
export function countdownText(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return minutes + ':' + String(rest).padStart(2, '0');
}
