import { getSession } from "@lpst/mercurial-auth/server";
import { redirect } from "next/navigation";
import Tracker from "./tracker";

export const dynamic = "force-dynamic";

export default async function Page() {
  const session = await getSession();
  if (!session) redirect("/sign-in");

  return (
    <Tracker
      user={{
        email: session.user.email,
        image: session.user.image,
        name: session.user.name,
      }}
    />
  );
}
