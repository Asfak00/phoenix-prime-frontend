import { mustBeAdmin } from "@/server/auth";
import { logout } from "../actions";
import { DeskNav } from "./DeskNav";
export default async function Desk({ children }: { children: React.ReactNode }) {
  await mustBeAdmin();
  return <div className="a-desk"><header className="a-side"><p className="a-name">Phoenix Prime</p><DeskNav /><div className="a-out"><a href="/" target="_blank">Open the website</a><form action={logout}><button>Sign out</button></form></div></header><main className="a-main">{children}</main></div>;
}
