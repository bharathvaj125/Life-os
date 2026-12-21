export interface Resource {
  title: string;
  provider: string;
  description: string;
  url: string;
  /** Date the link last answered with HTTP 200. Re-check before each release. */
  checkedOn: string;
}

export const RESOURCES: Resource[] = [
  { title: "PM Surya Ghar: Muft Bijli Yojana", provider: "pmsuryaghar.gov.in", description: "National rooftop solar scheme: eligibility, subsidy, registration and empanelled installers.", url: "https://pmsuryaghar.gov.in/", checkedOn: "4 Nov 2026" },
  { title: "TNPDCL (Tamil Nadu Power Distribution Corporation)", provider: "tnpdcl.org", description: "Your electricity company: rooftop solar and net-meter applications, tariff schedules and bills.", url: "https://www.tnpdcl.org/en/tnpdcl/", checkedOn: "21 Dec 2026" },
  { title: "TNERC tariff orders", provider: "tnerc.tn.gov.in", description: "The regulator's orders that set the domestic slabs and the free-units subsidy used in this app.", url: "https://tnerc.tn.gov.in/", checkedOn: "21 Dec 2026" },
  { title: "Tamil Nadu Energy Development Agency (TEDA)", provider: "teda.in", description: "State agency for renewable energy and the programme agency for the Tamil Nadu rooftop solar top-up.", url: "https://teda.in/", checkedOn: "21 Dec 2026" },
  { title: "Chennai Metro Rail", provider: "chennaimetrorail.org", description: "Routes, fares and travel cards: the lowest-carbon way across Chennai.", url: "https://chennaimetrorail.org/", checkedOn: "21 Dec 2026" },
  { title: "Mission LiFE", provider: "missionlife-moefcc.nic.in", description: "The national movement for Lifestyle for Environment, with everyday pledges and ideas.", url: "https://missionlife-moefcc.nic.in/", checkedOn: "21 Dec 2026" },
  { title: "Bureau of Energy Efficiency", provider: "beeindia.gov.in", description: "Star-label ratings and efficiency guidance for appliances such as ACs and fridges.", url: "https://beeindia.gov.in/", checkedOn: "4 Nov 2026" },
  { title: "Central Electricity Authority", provider: "cea.nic.in", description: "Publishes the CO₂ Baseline Database used for grid emission factors.", url: "https://cea.nic.in/", checkedOn: "4 Nov 2026" },
  { title: "PVGIS solar calculator", provider: "European Commission JRC", description: "Free tool to check expected solar yield for any location with your roof angle.", url: "https://re.jrc.ec.europa.eu/pvg_tools/en/", checkedOn: "4 Nov 2026" },
];
