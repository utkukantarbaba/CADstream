import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Live demo",
  description: "Explore a real FRC robot from Onshape in 3D, right in your browser. No account needed.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
