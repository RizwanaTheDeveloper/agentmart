import { cloudAssets, cloudImage } from '../cloud-assets';

export type BuyerListing = {
  id: string;
  title: string;
  type: string;
  purpose: 'Sale' | 'Rent';
  price: number;
  area: number;
  unit: string;
  city: string;
  locality: string;
  facing: string;
  bedrooms?: number;
  description: string;
  highlights: string[];
  district?: string;
  mandal?: string;
  plotCode?: string;
  survey?: string;
  approval?: string;
  seller?: string;
  contact?: string;
  road?: number;
  latitude?: number;
  longitude?: number;
  photo?: string;
  amenities?: string[];
  insights?: Record<string, string | number>;
};

// Fictional catalogue for UI preview. Never reads private seller workspace data.
export const listings: BuyerListing[] = [
{id:'buyer-sample-1',photo:cloudImage(cloudAssets.investing),title:'A fresh start in Thullur',type:'Plot',purpose:'Sale',price:7200000,area:267,unit:'sq yd',city:'Amaravati',locality:'Thullur',facing:'East',description:'Imagine a home shaped around your life. This fictional residential plot illustrates the space and location information available in a buyer listing.',highlights:['Residential plot','12 m approach road','East facing']},
{id:'buyer-sample-2',photo:cloudImage(cloudAssets.apartments),title:'Room for your next chapter',type:'Apartment',purpose:'Sale',price:8500000,area:1450,unit:'sq ft',city:'Vijayawada',locality:'Tadepalli',facing:'North',bedrooms:3,description:'A fictional three-bedroom apartment with space for slow mornings, family dinners and everything in between.',highlights:['3 bedrooms','Fourth floor','2 parking spaces']},
{id:'buyer-sample-3',photo:cloudImage(cloudAssets.house),title:'A place to settle into',type:'House',purpose:'Rent',price:28000,area:1800,unit:'sq ft',city:'Guntur',locality:'Mangalagiri',facing:'West',bedrooms:3,description:'Explore this sample independent home, designed to show how a rental listing looks in your buyer workspace.',highlights:['3 bedrooms','Independent house','Monthly rent']},
{id:'buyer-sample-4',photo:cloudImage(cloudAssets.investing),title:'Space for your big idea',type:'Commercial',purpose:'Sale',price:14500000,area:2200,unit:'sq ft',city:'Vijayawada',locality:'Benz Circle',facing:'North',description:'A fictional commercial space for imagining your next business address. Suitability and permissions require independent review.',highlights:['Commercial space','City location','North facing']},
{id:'buyer-sample-5',photo:cloudImage(cloudAssets.investing),title:'A little closer to nature',type:'Farm land',purpose:'Sale',price:4800000,area:1.5,unit:'acre',city:'Guntur',locality:'Tadikonda',facing:'East',description:'Open skies and room to dream. This fictional agricultural listing demonstrates the farm land browsing experience.',highlights:['Agricultural land','1.5 acre parcel','Rural setting']},
{id:'buyer-sample-6',photo:cloudImage(cloudAssets.apartments),title:'Your own quiet corner',type:'Apartment',purpose:'Rent',price:18000,area:1100,unit:'sq ft',city:'Amaravati',locality:'Rayapudi',facing:'South',bedrooms:2,description:'A fictional two-bedroom rental for exploring a simpler everyday routine. All details are illustrative.',highlights:['2 bedrooms','Monthly rent','South facing']},
{id:'buyer-sample-7',photo:cloudImage(cloudAssets.house),title:'Garden villa near the river',type:'House',purpose:'Sale',price:12500000,area:2400,unit:'sq ft',city:'Vijayawada',locality:'Gollapudi',facing:'East',bedrooms:4,description:'A fictional four-bedroom villa with a private garden, shown to preview how a family home appears in your buyer workspace.',highlights:['4 bedrooms','Private garden','East facing']},
{id:'buyer-sample-8',photo:cloudImage(cloudAssets.apartments),title:'Skyline apartment with a view',type:'Apartment',purpose:'Sale',price:6400000,area:1180,unit:'sq ft',city:'Amaravati',locality:'Mangalagiri',facing:'West',bedrooms:2,description:'A fictional two-bedroom apartment in a gated community, shown to preview the apartment listing layout.',highlights:['2 bedrooms','Gated community','Lift and parking']},
{id:'buyer-sample-9',photo:cloudImage(cloudAssets.investing),title:'Prime plot for long-term growth',type:'Plot',purpose:'Sale',price:5400000,area:200,unit:'sq yd',city:'Guntur',locality:'Amaravati Road',facing:'North',description:'A fictional investment plot near a planned corridor, shown to preview how plot listings and investment details appear.',highlights:['Residential plot','Near main road','North facing']},
{id:'buyer-sample-10',photo:cloudImage(cloudAssets.house),title:'Family home for rent',type:'House',purpose:'Rent',price:32000,area:2000,unit:'sq ft',city:'Vijayawada',locality:'Benz Circle',facing:'South',bedrooms:3,description:'A fictional independent house available for rent, shown to preview the rental listing layout.',highlights:['3 bedrooms','Monthly rent','Near schools']}
];
