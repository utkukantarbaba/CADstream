import { errorResponse, requireUser } from "@/lib/api-auth";
import { deleteUserKeys, savedKeyInfo } from "@/lib/user-keys";

/** Whether the signed-in user has Onshape keys saved on their account (never returns the keys) */
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    return Response.json(await savedKeyInfo(user.id));
  } catch (e) {
    return errorResponse(e);
  }
}

/** Forget the saved keys. Projects already connected keep their own encrypted copy and keep working. */
export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req);
    await deleteUserKeys(user.id);
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
