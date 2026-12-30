import type { mobility } from "@kynex/motion-experimental";

/**
 * What the camera locks on to for a movement. The neck is often done holding the phone, with only the head and
 * shoulders in view: the usual lock needs a hip and would show nothing at all (owner's phone, 31 Dec 2026).
 */
export const anchorFor = (joint: mobility.MobilityJoint): "torso" | "head-shoulders" => (joint === "neck" ? "head-shoulders" : "torso");
