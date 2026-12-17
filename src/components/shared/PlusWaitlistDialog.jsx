import { useEffect, useState } from "react";
import { addDoc, collection } from "firebase/firestore";
import { CheckCircle2 } from "lucide-react";
import { auth, firestore } from "../../firebase/firebase";
import { Button, Dialog } from "../ui";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The one "UdyamPath Plus" dialog (PLAN §4.6: two copies → one component; the button joins a waitlist
 * instead of an alert() that pretended to open a purchase page). Radix dialog: focus trap, Escape closes.
 */
export default function PlusWaitlistDialog({ open, onOpenChange, feature = "plus" }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setEmail(auth.currentUser?.email || "");
      setState("idle");
      setError("");
    }
  }, [open]);

  const join = async (event) => {
    event.preventDefault();
    if (!EMAIL.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setError("");
    setState("saving");
    try {
      await addDoc(collection(firestore, "waitlist"), {
        email: email.trim().toLowerCase(),
        uid: auth.currentUser?.uid || null,
        feature,
        createdAt: Date.now(),
      });
      setState("done");
    } catch {
      setState("idle");
      setError("Couldn't add you to the list. Check your connection and try again.");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="UdyamPath Plus is coming"
      description="Mentorship sessions, mock interviews with real reviewers and extra career tools. Join the waitlist and we'll email you when it opens. No payment now."
    >
      {state === "done" ? (
        <div className="flex flex-col items-start gap-3">
          <p className="flex items-center gap-2 font-semibold text-success">
            <CheckCircle2 size={18} strokeWidth={1.75} aria-hidden="true" /> You're on the list.
          </p>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>Close</Button>
        </div>
      ) : (
        <form onSubmit={join} noValidate className="flex flex-col gap-3">
          <label htmlFor="plus-email" className="text-sm font-semibold text-n-800">Email</label>
          <input
            id="plus-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "plus-email-error" : undefined}
            className="h-11 rounded-md border border-n-300 bg-n-0 px-3 text-n-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400"
          />
          {error ? <p id="plus-email-error" className="text-sm text-danger" role="alert">{error}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>Not now</Button>
            <Button type="submit" loading={state === "saving"}>Join the waitlist</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
