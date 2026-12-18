import { Landing } from "@/components/Landing";
import { SITE_URL } from "@/lib/site";

// Tells Google the site's name ("CadOn") so a search for it shows this site with the right title.
const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebSite", name: "CadOn", alternateName: ["Cad On", "getcadon"], url: `${SITE_URL}/` },
    {
      "@type": "SoftwareApplication",
      name: "CadOn",
      url: `${SITE_URL}/`,
      applicationCategory: "DesignApplication",
      operatingSystem: "Web",
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      description:
        "The live 3D view of your team's Onshape design. Follow the robot as it changes and pin notes, questions and suggestions right on the parts.",
    },
  ],
};

export default function Page() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
      <Landing />
    </>
  );
}
