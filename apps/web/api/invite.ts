// GET /api/invite: 204 for a listed invite token in the X-Paraeus-Invite header, 403 otherwise.
import { handleInvite } from "./_lib/invite.js";

export async function GET(request: Request): Promise<Response> {
  return handleInvite(request, process.env);
}
