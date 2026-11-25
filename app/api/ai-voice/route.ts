import {ApiError,failure} from '../../http';
import {assertClientAiUser} from '../../client-ai';
import {voiceProxy} from '../../ai-voice';
import {aiUser} from '../../ai-guest';
import {clientAiDisabled} from '../../client-ai-flag';
export const dynamic='force-dynamic';
// Voice for the customer assistant (3D avatar). Couriers and restaurant staff are refused.
export async function POST(request:Request){// 💤 Customer AI off (app/client-ai-flag.ts): 503 first.
const off=clientAiDisabled();if(off)return off;try{const u=await aiUser(request);if(!u)throw new ApiError(401,'AI_LOGIN_REQUIRED');assertClientAiUser(u);return await voiceProxy(request,'voice:'+u.userId)}catch(e){return failure(e)}}
