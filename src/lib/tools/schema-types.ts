/** Which schema.org types describe a business. From schema.org's own list, so "Dentist" or "HairSalon" counts like "LocalBusiness". */

const words = (s: string) => new Set(s.trim().split(/\s+/));

const LOCAL = words(`
  LocalBusiness AnimalShelter ArchiveOrganization AutomotiveBusiness AutoBodyShop AutoDealer AutoPartsStore AutoRental AutoRepair AutoWash GasStation MotorcycleDealer MotorcycleRepair
  ChildCare Dentist DryCleaningOrLaundry EmergencyService FireStation Hospital PoliceStation EmploymentAgency EntertainmentBusiness AdultEntertainment AmusementPark ArtGallery Casino ComedyClub
  MovieTheater NightClub FinancialService AccountingService AutomatedTeller BankOrCreditUnion InsuranceAgency FoodEstablishment Bakery BarOrPub Brewery CafeOrCoffeeShop Distillery
  FastFoodRestaurant IceCreamShop Restaurant Winery GovernmentOffice PostOffice HealthAndBeautyBusiness BeautySalon DaySpa HairSalon HealthClub NailSalon TattooParlor
  HomeAndConstructionBusiness Electrician GeneralContractor HVACBusiness HousePainter Locksmith MovingCompany Plumber RoofingContractor InternetCafe LegalService Attorney Notary Library
  LodgingBusiness BedAndBreakfast Campground Hostel Hotel Motel Resort SkiResort VacationRental MedicalBusiness MedicalClinic Optician Pharmacy Physician IndividualPhysician PhysiciansOffice
  CovidTestingFacility VeterinaryCare ProfessionalService RadioStation RealEstateAgent RecyclingCenter SelfStorage ShoppingCenter SportsActivityLocation BowlingAlley ExerciseGym GolfCourse
  PublicSwimmingPool SportsClub StadiumOrArena TennisComplex Store BikeStore BookStore ClothingStore ComputerStore ConvenienceStore DepartmentStore ElectronicsStore Florist FurnitureStore
  GardenStore GroceryStore HardwareStore HobbyShop HomeGoodsStore JewelryStore LiquorStore MensClothingStore MobilePhoneStore MovieRentalStore MusicStore OfficeEquipmentStore OutletStore
  PawnShop PetStore ShoeStore SportingGoodsStore TireShop ToyStore WholesaleStore TelevisionStation TouristInformationCenter TravelAgency`);

const COMPANY = words(`
  Organization Corporation OnlineBusiness OnlineStore Airline Consortium Cooperative EducationalOrganization CollegeOrUniversity ElementarySchool HighSchool MiddleSchool Preschool School
  GovernmentOrganization LibrarySystem MedicalOrganization DiagnosticLab NGO NewsMediaOrganization PerformingGroup DanceGroup MusicGroup TheaterGroup PoliticalParty ResearchOrganization
  SportsOrganization SportsTeam WorkersUnion`);

export const isLocalType = (type: string) => LOCAL.has(type);
/** A company of any kind, with or without a shop people can visit. */
export const isCompanyType = (type: string) => LOCAL.has(type) || COMPANY.has(type);
