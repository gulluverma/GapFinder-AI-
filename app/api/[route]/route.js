import {api} from '../../../lib/platform.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export function GET(request){return api(request)}
export function POST(request){return api(request)}
