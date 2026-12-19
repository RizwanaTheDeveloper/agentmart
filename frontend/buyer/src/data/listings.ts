export type BuyerListing = {
  id: string;
  title: string;
  type: string;
  purpose: 'Sale' | 'Rent';
  status?: 'Available' | 'Sold' | 'Rented'; // Sold / Rented properties stay visible with a tag
  price: number;
  area: number;
  unit: string;
  city: string;
  locality: string;
  facing?: string;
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
  photos?: string[];
  video?: string;
  videoPoster?: string;
  amenities?: string[];
  insights?: Record<string, string | number>;
  // How many times buyers opened the property (one per buyer every 30 minutes), as the seller sees it.
  views?: number;
};

// Fictional catalogue for UI preview. Never reads private seller workspace data.
export const listings: BuyerListing[] = [
{id:'buyer-sample-1',title:'A fresh start in Thullur',type:'Plot',purpose:'Sale',price:7200000,area:267,unit:'sq yd',city:'Amaravati',locality:'Thullur',facing:'East',description:'Imagine a home shaped around your life. This fictional residential plot illustrates the space and location information available in a buyer listing.',highlights:['Residential plot','12 m approach road','East facing']},
{id:'buyer-sample-2',title:'Room for your next chapter',type:'Apartment',purpose:'Sale',price:8500000,area:1450,unit:'sq ft',city:'Vijayawada',locality:'Tadepalli',facing:'North',bedrooms:3,description:'A fictional three-bedroom apartment with space for slow mornings, family dinners and everything in between.',highlights:['3 bedrooms','Fourth floor','2 parking spaces'],insights:{bankLoan:'Yes'}},
{id:'buyer-sample-3',title:'A place to settle into',type:'House',purpose:'Rent',price:28000,area:1800,unit:'sq ft',city:'Guntur',locality:'Mangalagiri',facing:'West',bedrooms:3,description:'Explore this sample independent home, designed to show how a rental listing looks in your buyer workspace.',highlights:['3 bedrooms','Independent house','Monthly rent']},
{id:'buyer-sample-4',title:'Space for your big idea',type:'Commercial',purpose:'Sale',price:14500000,area:2200,unit:'sq ft',city:'Vijayawada',locality:'Benz Circle',facing:'North',description:'A fictional commercial space for imagining your next business address. Suitability and permissions require independent review.',highlights:['Commercial space','City location','North facing']},
{id:'buyer-sample-5',title:'A little closer to nature',type:'Farm land',purpose:'Sale',price:4800000,area:1.5,unit:'acre',city:'Guntur',locality:'Tadikonda',facing:'East',description:'Open skies and room to dream. This fictional agricultural listing demonstrates the farm land browsing experience.',highlights:['Agricultural land','1.5 acre parcel','Rural setting']},
{id:'buyer-sample-6',title:'Your own quiet corner',type:'Apartment',purpose:'Rent',price:18000,area:1100,unit:'sq ft',city:'Amaravati',locality:'Rayapudi',facing:'South',bedrooms:2,description:'A fictional two-bedroom rental for exploring a simpler everyday routine. All details are illustrative.',highlights:['2 bedrooms','Monthly rent','South facing']},
{id:'buyer-sample-7',title:'Sunlight on every floor',type:'House',purpose:'Sale',price:12500000,area:2400,unit:'sq ft',city:'Vijayawada',locality:'Gunadala',facing:'East',bedrooms:4,description:'A fictional duplex house with a terrace garden and room for a growing family. All details are illustrative.',highlights:['4 bedrooms','Duplex','Terrace garden'],insights:{bankLoan:'Yes'}},
{id:'buyer-sample-8',title:'Close to the river breeze',type:'Apartment',purpose:'Sale',price:6200000,area:1250,unit:'sq ft',city:'Vijayawada',locality:'Bhavanipuram',facing:'North',bedrooms:2,description:'A sample two-bedroom flat a short walk from the riverfront, shown to illustrate an apartment listing.',highlights:['2 bedrooms','Lift and power backup','Covered parking'],insights:{bankLoan:'Yes'}},
{id:'buyer-sample-9',title:'A corner plot with room to grow',type:'Plot',purpose:'Sale',price:5400000,area:200,unit:'sq yd',city:'Guntur',locality:'Pedakakani',facing:'North',description:'A fictional corner residential plot in a gated layout. Approvals and title require independent verification.',highlights:['Corner plot','Gated layout','30 ft road']},
{id:'buyer-sample-10',title:'Shopfront on a busy street',type:'Commercial',purpose:'Rent',price:45000,area:650,unit:'sq ft',city:'Guntur',locality:'Brodipet',facing:'South',description:'A sample ground-floor shop for imagining a retail business. Footfall and permissions are illustrative only.',highlights:['Ground floor','Main road frontage','Monthly rent']},
{id:'buyer-sample-11',title:'Mango grove retreat',type:'Farm land',purpose:'Sale',price:9500000,area:3,unit:'acre',city:'Amaravati',locality:'Velagapudi',facing:'West',description:'A fictional mango orchard with a bore well, shown to demonstrate a larger agricultural listing.',highlights:['Mango orchard','Bore well','3 acre parcel']},
{id:'buyer-sample-12',title:'Starter home near the capital',type:'Apartment',purpose:'Sale',price:3900000,area:850,unit:'sq ft',city:'Amaravati',locality:'Mandadam',facing:'East',bedrooms:1,description:'A compact fictional one-bedroom apartment, ideal for a first home or a rental investment.',highlights:['1 bedroom','Ready to move','East facing'],insights:{bankLoan:'Yes'}},
{id:'buyer-sample-13',title:'Family home with a courtyard',type:'House',purpose:'Rent',price:22000,area:1500,unit:'sq ft',city:'Vijayawada',locality:'Patamata',facing:'North',bedrooms:2,description:'A sample independent house with an open courtyard and a quiet lane. All details are illustrative.',highlights:['2 bedrooms','Courtyard','Quiet lane']},
{id:'buyer-sample-14',title:'Office floor for a growing team',type:'Commercial',purpose:'Rent',price:95000,area:3200,unit:'sq ft',city:'Vijayawada',locality:'MG Road',facing:'East',description:'A fictional furnished office floor with parking, shown to illustrate a commercial rental listing.',highlights:['Furnished','12 parking slots','Monthly rent']},
{id:'buyer-sample-15',title:'Plot by the new ring road',type:'Plot',purpose:'Sale',price:3600000,area:180,unit:'sq yd',city:'Vijayawada',locality:'Gollapudi',facing:'West',description:'A sample residential plot near a planned ring road. Road plans and approvals require independent review.',highlights:['Residential plot','Near ring road','West facing']},
{id:'buyer-sample-16',title:'Penthouse with city views',type:'Apartment',purpose:'Sale',price:21000000,area:3000,unit:'sq ft',city:'Guntur',locality:'Lakshmipuram',facing:'North',bedrooms:4,description:'A fictional top-floor penthouse with a private terrace. Every detail is illustrative.',highlights:['4 bedrooms','Private terrace','Top floor']},
{id:'buyer-sample-17',title:'Green fields by the canal',type:'Farm land',purpose:'Sale',price:3200000,area:2,unit:'acre',city:'Guntur',locality:'Tenali',facing:'South',description:'A sample paddy field with canal irrigation, shown to demonstrate farm land browsing.',highlights:['Canal irrigation','Paddy land','2 acre parcel']},
{id:'buyer-sample-18',title:'Bright flat for students and staff',type:'Apartment',purpose:'Rent',price:12000,area:900,unit:'sq ft',city:'Guntur',locality:'Namburu',facing:'East',bedrooms:2,description:'A fictional rental flat near colleges and a bus stop. All details are illustrative.',highlights:['2 bedrooms','Near colleges','Monthly rent']},
{id:'buyer-sample-19',title:'Villa in a gated community',type:'House',purpose:'Sale',price:16500000,area:2800,unit:'sq ft',city:'Amaravati',locality:'Undavalli',facing:'East',bedrooms:4,description:'A sample villa with a clubhouse and 24-hour security, shown to illustrate a premium house listing.',highlights:['4 bedrooms','Gated community','Clubhouse'],insights:{bankLoan:'Yes'}},
{id:'buyer-sample-20',title:'Warehouse near the highway',type:'Commercial',purpose:'Sale',price:28000000,area:10000,unit:'sq ft',city:'Vijayawada',locality:'Kanuru',facing:'South',description:'A fictional warehouse with truck access near a national highway. Permissions require independent review.',highlights:['Truck access','Near highway','High ceiling']}
];
