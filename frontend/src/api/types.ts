// Shapes the screens work with, built in backend.ts. Field names match the database columns.

export type ID = number
export type Flag = 0 | 1
/** "YYYY-MM-DD" */
export type ISODate = string
/** "YYYY-MM-DDTHH:MM:SS" */
export type DateTime = string

// ---------- database rows ----------
export interface Customer {
  CustomerID: ID
  FirstName: string
  LastName: string
  Address: string | null
  Phone: string | null
  Email: string | null
}

export interface VehicleType {
  TypeID: ID
  Brand: string
  Model: string
  ModelYear: number
  TireType: string | null
  EngineType: string | null
}

export interface Test {
  TestID: ID
  TestName: string
  LaborHours: number
  LaborRate: number
}

export interface Part {
  PartID: ID
  PartName: string
  UnitPrice: number
  ReplacementID: ID
  Quantity: number
  PriceCharged: number
}

/** A part and the car types it fits (USED_IN) */
export interface PartFit extends Part {
  Fits: VehicleType[]
}

export interface ServicePackage {
  PackageID: ID
  PackageName: string
  ServiceYear: number
  Description: string | null
}

export interface TimeSlot {
  SlotID: ID
  SlotDate: ISODate
  ScheduledTime: string
  EstimatedHours: number
}

/** The database statuses, plus Ready: in progress with nothing left to record */
export type Status = 'Scheduled' | 'CheckedIn' | 'InProgress' | 'Ready' | 'Completed' | 'Cancelled'
export type DiagnosticResult = 'Passed' | 'Failed' | 'Pending'

export interface PerformedTest {
  AppointmentID: ID
  TestID: ID
  ActualLaborHours: number
  ActualLaborRate: number
  DiagnosticResults: DiagnosticResult
  Notes: string | null
  IsAdditional: Flag
}

export interface PerformedReplacement {
  AppointmentID: ID
  ReplacementID: ID
  ActualLaborHours: number
  ActualLaborRate: number
  IsAdditional: Flag
}

// ---------- API responses ----------
export interface Vehicle extends VehicleType {
  VID: ID
  Mileage: number
  Color: string | null
  Interior: string | null
  Category: 'CustomerOwned' | 'Inventory' | null
  LicensePlate: string | null
  State: string | null
  Cost: number | null
  /** e.g. "2024 Toyota Camry" */
  Label: string
}

export interface OwnedVehicle extends Vehicle {
  StartDate: ISODate
}

export interface Sale {
  VID: ID
  PurchaseID: ID
  SaleDate: ISODate
  SoldPrice: number
  DealerCost: number
  Profit: number
  Label: string
  Buyers: string
  BuyerIDs: ID[]
}

export interface SaleBill {
  VID: ID
  PurchaseID: ID
  SaleDate: ISODate
  SoldPrice: number
  DealerCost: number
  buyers: Customer[]
  vehicle: Vehicle
}

export interface Replacement {
  ReplacementID: ID
  ReplacementName: string
  LaborTime: number
  LaborRate: number
  parts: Part[]
}

export interface PackageTest extends Test {
  IsMandatory: Flag
}

export interface PackageReplacement extends Replacement {
  /** Labor hours for this job inside the package */
  LaborHours: number
  IsMandatory: Flag
}

export interface PackageWithItems extends ServicePackage {
  tests: PackageTest[]
  replacements: PackageReplacement[]
}

export interface PackageSuggestion {
  PackageID: ID
  PackageName: string
  AgeYears: number
  Basis: string
}

export interface Slot extends TimeSlot {
  Booked: boolean
}

export interface AppointmentRow {
  AppointmentID: ID
  BookingDate: ISODate
  DropOffTime: DateTime | null
  PickUpTime: DateTime | null
  Status: Exclude<Status, 'Ready'>
  CustomerID: ID
  VID: ID
  SlotID: ID
  PackageID: ID
}

export interface Appointment extends Omit<AppointmentRow, 'Status'> {
  Status: Status
  SlotDate: ISODate
  ScheduledTime: string
  EstimatedHours: number
  CustomerName: string
  Phone: string | null
  VehicleLabel: string
  LicensePlate: string | null
  State: string | null
  PackageName: string
}

/** Why a task is on the work order. Anything but Package is additional (IsAdditional = 1 in the database). */
export type Source = 'Package' | 'FailedTest' | 'Extra'

export interface WorkOrderTest extends Test {
  Source: Source
  IsMandatory: Flag
  result: PerformedTest | null
  /** Replacements the car needs if this test fails */
  repairsIfFailed: string[]
}

export interface WorkOrderReplacement extends Replacement {
  LaborHours: number
  Source: Source
  IsMandatory: Flag
  performed: PerformedReplacement | null
  /** Failed tests that made this work necessary */
  AddedBecause: string[]
  /** False when a part does not fit this car type; the backend refuses such work */
  Fits: boolean
}

export interface WorkOrder {
  appointment: Appointment
  customer: Customer
  vehicle: Vehicle
  package: Pick<ServicePackage, 'PackageID' | 'PackageName' | 'Description'>
  ServiceNotes: string
  /** Work that must still be recorded before the car can be picked up */
  Outstanding: string[]
  tests: WorkOrderTest[]
  replacements: WorkOrderReplacement[]
}

export interface BillTest {
  TestID: ID
  Name: string
  Result: DiagnosticResult
  Notes: string | null
  Hours: number
  Rate: number
  Labor: number
  IsAdditional: Flag
}

export interface BillPart {
  PartID: ID
  PartName: string
  Quantity: number
  PriceCharged: number
  Total: number
}

export interface BillReplacement {
  ReplacementID: ID
  Name: string
  Hours: number
  Rate: number
  Labor: number
  parts: BillPart[]
  PartsTotal: number
  IsAdditional: Flag
  AddedBecause: string[]
}

export interface ServiceBill {
  appointment: Appointment
  customer: Customer
  vehicle: Vehicle
  ServiceNotes: string
  DurationHours: number | null
  tests: BillTest[]
  replacements: BillReplacement[]
  LaborTotal: number
  PartsTotal: number
  Total: number
}

export interface SalesTotals {
  CarsSold: number
  Revenue: number
  Profit: number
}

export interface SalesReportRow extends SalesTotals {
  TypeID: ID
  Brand: string
  Model: string
  ModelYear: number
  AvgProfit: number
}

export interface SalesTrend {
  interval: string
  points: (SalesTotals & { Label: string })[]
}

export interface SalesReportData {
  rows: SalesReportRow[]
  trend: SalesTrend
}

export interface CustomerReportRow extends Customer {
  Name: string
  LastPurchaseDate: ISODate | null
  VehiclesPurchased: number
  TotalSpent: number
  TotalProfit: number
  LastAppointmentBooked: ISODate | null
  LastServiceDate: ISODate | null
}

export interface DurationRow extends Appointment {
  DurationHours: number
}
