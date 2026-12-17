import { useQuery, useQueryClient } from "@tanstack/react-query";
import { httpsCallable } from "firebase/functions";
import { functions } from "../../firebase/firebase";
import { useAuthUser } from "../pathway/api";

export function useTracks() {
  return useQuery({
    queryKey: ["simulator-tracks"],
    queryFn: async () => {
      const response = await fetch("/simulatorTracks.json");
      if (!response.ok) throw new Error("Couldn't load simulator tracks.");
      return (await response.json()).tracks;
    },
    staleTime: Infinity,
  });
}

const call = async (name, data) => (await httpsCallable(functions, name)(data)).data;

/** Server state for one track: unlocked?, the run, and the server clock (so countdowns don't trust the device clock). */
export function useSimulatorState(trackId) {
  const { user, loading } = useAuthUser();
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["simulator", user?.uid, trackId],
    queryFn: async () => {
      const data = await call("simulatorState", { trackId });
      return { ...data, clockOffset: data.serverNow - Date.now() };
    },
    enabled: Boolean(user && trackId),
    retry: false,
  });
  const store = (data) =>
    client.setQueryData(["simulator", user?.uid, trackId], (current) => ({ ...current, run: data.run, clockOffset: data.serverNow - Date.now() }));
  return {
    user,
    authLoading: loading,
    ...query,
    start: async () => {
      const data = await call("simulatorStart", { trackId });
      store(data);
      return data;
    },
    submit: async (answers) => {
      const data = await call("simulatorSubmit", { trackId, answers });
      store(data);
      return data;
    },
  };
}

/** Friendly message for a callable error (DESIGN_PRINCIPLES §9: what happened + what to do). */
export function simulatorError(error) {
  if (!error) return "";
  if (error.code === "functions/unavailable" || error.code === "functions/internal") {
    return "The simulator service isn't reachable. Check your connection, or start the Functions emulator when developing.";
  }
  return error.message || "Something went wrong. Try again.";
}
