import { Injectable } from '@nestjs/common';

@Injectable()
export class AiClientService {
  async isHealthy(): Promise<boolean> {
    const url = process.env.AI_SERVICE_URL;
    const key = process.env.INTERNAL_API_KEY;
    if (!url || !key) return false;

    try {
      const response = await fetch(new URL('/health', url), {
        headers: { 'X-Internal-Key': key },
        redirect: 'error',
        signal: AbortSignal.timeout(3000),
      });
      await response.body?.cancel();
      return response.ok;
    } catch {
      return false;
    }
  }
}
