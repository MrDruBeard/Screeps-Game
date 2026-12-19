'use strict';

const MAX_BYTES = 65536;

// The host supplies a separately approved response source; no connection is opened here.
function boundedDigest(readResponse) {
  if (typeof readResponse !== 'function') throw new TypeError('response source required');
  return async signal => {
    if (signal && signal.aborted) throw Error('aborted');
    const response = await readResponse(signal);
    if (!response || response.status !== 200 || response.redirected ||
        !response.headers || !response.body || typeof response.body.getReader !== 'function') {
      try { if (response && response.body) response.body.cancel().catch(() => {}); } catch {}
      throw Error('digest unavailable');
    }
    const length = response.headers.get('content-length');
    if (length !== null && (!/^(0|[1-9]\d*)$/.test(length) ||
        !Number.isSafeInteger(Number(length)) || Number(length) > MAX_BYTES)) {
      try { response.body.cancel().catch(() => {}); } catch {}
      throw Error('invalid digest length');
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8', {fatal: true});
    let bytes = 0, result = '', done = false;
    const onAbort = () => { reader.cancel().catch(() => {}); };
    if (signal) signal.addEventListener('abort', onAbort, {once: true});
    try {
      for (;;) {
        if (signal && signal.aborted) throw Error('aborted');
        const part = await reader.read();
        if (signal && signal.aborted) throw Error('aborted');
        if (part.done) { done = true; break; }
        if (!(part.value instanceof Uint8Array)) throw Error('invalid digest body');
        bytes += part.value.byteLength;
        if (bytes > MAX_BYTES) throw Error('digest too large');
        result += decoder.decode(part.value, {stream: true});
      }
      return result + decoder.decode();
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort);
      if (!done) { try { reader.cancel().catch(() => {}); } catch {} }
      reader.releaseLock();
    }
  };
}

module.exports = {boundedDigest};
