"use client";
import { useActionState } from "react";
import { STATUS, type Status } from "@/forms/types";
import { removeRequest, storeRequest } from "../../../actions";
export function RequestForm({ id, name, status, note }: { id: string; name: string; status: Status; note: string }) {
  const [saved, act, busy] = useActionState(storeRequest, null);
  return (<>
    <form action={act} className="a-stack" key={`${status}${note}`}><input type="hidden" name="id" value={id} />
      <label className="a-label">Status<select className="a-in" name="status" defaultValue={status}>{Object.entries(STATUS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label><p className="a-help">“Cancelled” makes the call time free again.</p>
      <label className="a-label">Private note<textarea className="a-in" name="note" rows={5} maxLength={5000} defaultValue={note} /></label>
      <div className="a-row"><button className="a-btn is-main" disabled={busy}>{busy ? "Saving…" : "Save"}</button><span role="status" className={saved?.ok === false ? "a-bad" : undefined}>{saved?.message}</span></div></form>
    <form action={removeRequest} className="a-delete" onSubmit={(e) => { if (!confirm(`Delete the request from ${name}? This cannot be undone.`)) e.preventDefault(); }}><input type="hidden" name="id" value={id} /><button className="a-btn is-danger">Delete this request</button></form>
  </>);
}
