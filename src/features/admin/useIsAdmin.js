import { useEffect, useState } from "react";
import { getIdTokenResult } from "firebase/auth";

/** Reads the `admin` custom claim from the signed-in user's ID token. */
export function useIsAdmin(user) {
  const [state, setState] = useState({ checked: false, admin: false });
  useEffect(() => {
    if (!user) {
      setState({ checked: true, admin: false });
      return;
    }
    getIdTokenResult(user)
      .then((token) => setState({ checked: true, admin: token.claims.admin === true }))
      .catch(() => setState({ checked: true, admin: false }));
  }, [user]);
  return state;
}
