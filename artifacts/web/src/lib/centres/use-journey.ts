import { useQuery } from "@tanstack/react-query";
import { fetchJourney, JOURNEY_KEY, type Journey } from "./api.ts";

/** The patient's journey, read once and kept. Undefined while it is not known: offer no visit then. */
export const useJourney = (): Journey | undefined => useQuery({ queryKey: JOURNEY_KEY, queryFn: fetchJourney, staleTime: 60_000 }).data;
