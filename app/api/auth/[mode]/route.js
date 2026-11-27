import {auth} from '../../../../lib/platform.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function POST(request,{params}){const {mode}=await params;return auth(request,mode)}
