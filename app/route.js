import {home} from '../lib/platform.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export function GET(request){return home(request)}
