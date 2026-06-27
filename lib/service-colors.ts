/** Distinct palette for calendar events — keyed by service id. */
const SERVICE_PALETTE = [
  { bg: "bg-blue-50", border: "border-blue-400", text: "text-blue-900", dot: "bg-blue-400" },
  { bg: "bg-purple-50", border: "border-purple-400", text: "text-purple-900", dot: "bg-purple-400" },
  { bg: "bg-teal-50", border: "border-teal-400", text: "text-teal-900", dot: "bg-teal-400" },
  { bg: "bg-orange-50", border: "border-orange-400", text: "text-orange-900", dot: "bg-orange-400" },
  { bg: "bg-pink-50", border: "border-pink-400", text: "text-pink-900", dot: "bg-pink-400" },
  { bg: "bg-indigo-50", border: "border-indigo-400", text: "text-indigo-900", dot: "bg-indigo-400" },
  { bg: "bg-cyan-50", border: "border-cyan-400", text: "text-cyan-900", dot: "bg-cyan-400" },
  { bg: "bg-amber-50", border: "border-amber-400", text: "text-amber-900", dot: "bg-amber-400" },
] as const;

export type ServiceColor = (typeof SERVICE_PALETTE)[number];

/** Stable color for a service based on its id. */
export function getServiceColor(serviceId: string): ServiceColor {
  let hash = 0;
  for (let i = 0; i < serviceId.length; i++) {
    hash = ((hash << 5) - hash + serviceId.charCodeAt(i)) | 0;
  }
  return SERVICE_PALETTE[Math.abs(hash) % SERVICE_PALETTE.length];
}
