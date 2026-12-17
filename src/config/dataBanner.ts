// Label added to exports and reports. Empty when a real data source is configured.
import { env } from './env';
export const dataBanner = env.dataSource === 'seed' ? 'DEMO / SIMULATED DATA — not APSCSCL measurements' : '';
