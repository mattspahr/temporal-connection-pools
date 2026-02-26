import { proxyActivities } from '@temporalio/workflow';
import type { Activities } from './activities';

const { queryDatabase } = proxyActivities<Activities>({
  startToCloseTimeout: '30s',
});

export async function connectionPoolTestWorkflow(): Promise<string[]> {
  const results: string[] = [];

  results.push(await queryDatabase('query-1'));
  results.push(await queryDatabase('query-2'));
  results.push(await queryDatabase('query-3'));

  return results;
}
