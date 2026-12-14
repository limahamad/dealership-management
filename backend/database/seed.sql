START TRANSACTION;
INSERT INTO CUSTOMER (CustomerID,FirstName,LastName,Address,Phone,Email) VALUES
(1,'Emma','Bennett','101 Demo Lane, Newark, NJ 07102','973-555-0101','emma.bennett@example.com'),
(2,'James','Wilson','202 Demo Lane, Jersey City, NJ 07302','201-555-0102','james.wilson@example.com'),
(3,'Olivia','Parker','303 Demo Lane, Trenton, NJ 08608','609-555-0103','olivia.parker@example.com');
INSERT INTO VEHICLE_TYPE (TypeID,Brand,Model,ModelYear,TireType,EngineType) VALUES
(1,'Toyota','Corolla',2024,'205/55 R16','Hybrid'),
(2,'Hyundai','Tucson',2023,'235/55 R19','Petrol');
INSERT INTO VEHICLE (VID,Color,Mileage,Interior,TypeID) VALUES
(1,'White',12000,'Cloth',1),(2,'Blue',22000,'Leather',2),
(3,'Silver',3000,'Cloth',1),(4,'Black',55000,'Leather',2);
INSERT INTO INVENTORY (VID,Cost) VALUES (3,18000.00),(4,15000.00);
INSERT INTO CUSTOMER_OWNED (VID,LicensePlate,State) VALUES (1,'D01-MDL','NJ'),(2,'D02-MDL','NJ');
INSERT INTO OWNS (VID,CustomerID,StartDate) VALUES (1,1,'2025-01-10'),(1,2,'2025-01-10'),(2,3,'2025-02-15');
INSERT INTO PURCHASE (VID,PurchaseID,SaleDate,SoldPrice,DealerCost) VALUES (1,1,'2025-01-10',22000.00,18000.00),(2,1,'2025-02-15',26000.00,23000.00);
INSERT INTO MAKES (CustomerID,VID,PurchaseID) VALUES (1,1,1),(2,1,1),(3,2,1);
INSERT INTO TEST (TestID,TestName,LaborHours,LaborRate) VALUES
(1,'Brake inspection',0.50,40.00),(2,'Battery diagnostic',0.25,40.00),(3,'Alignment diagnostic',0.50,40.00);
INSERT INTO PART_REPLACEMENT (ReplacementID,ReplacementName,LaborTime,LaborRate) VALUES
(1,'Engine oil change',0.50,40.00),(2,'Brake pad replacement',1.00,40.00),(3,'Battery replacement',0.50,40.00);
INSERT INTO PART (PartID,PartName,UnitPrice,ReplacementID,Quantity,PriceCharged) VALUES
(1,'Engine oil (litre)',8.00,1,4,12.00),(2,'Front brake pad set',35.00,2,1,60.00),
(3,'Hybrid-compatible battery',70.00,3,1,100.00),(4,'Brake fitting kit',5.00,2,1,10.00);
INSERT INTO USED_IN (PartID,TypeID) VALUES (1,1),(1,2),(2,1),(3,1),(4,1);
INSERT INTO FAILURE_REQUIRES (TestID,ReplacementID) VALUES (1,2),(2,3),(3,2);
INSERT INTO SERVICE_PACKAGE (PackageID,PackageName,ServiceYear,Description) VALUES
(1,'Annual hybrid care',1,'Annual inspection and oil change'),
(2,'Diagnostic visit',0,'Inspection with optional battery diagnostic');
INSERT INTO CONTAINS (PackageID,TestID,IsMandatory) VALUES (1,1,1),(1,3,0),(2,1,1),(2,2,0);
INSERT INTO REQUIRES (PackageID,ReplacementID,LaborHours,LaborRate,IsMandatory) VALUES (1,1,0.50,40.00,1);
INSERT INTO TIME_SLOT (SlotID,`Date`,ScheduledTime,EstimatedHours) VALUES
(1,'2025-03-10','09:00:00',2.00),(2,DATE_ADD(CURRENT_DATE,INTERVAL 30 DAY),'10:00:00',2.00),
(3,DATE_ADD(CURRENT_DATE,INTERVAL 30 DAY),'10:30:00',1.00),
(4,DATE_ADD(CURRENT_DATE,INTERVAL 31 DAY),'09:00:00',2.00);
INSERT INTO SERVICE_APPOINTMENT (AppointmentID,BookingDate,Status,CustomerID,VID,SlotID,PackageID) VALUES
(1,'2025-03-01','Scheduled',1,1,1,1),
(2,CURRENT_DATE,'Scheduled',3,2,2,2);
INSERT INTO ADDITIONALLY_SCHEDULED_TEST (AppointmentID,TestID) VALUES (1,2),(2,3);
INSERT INTO ADDITIONALLY_SCHEDULED_REPLACEMENT (AppointmentID,ReplacementID) VALUES (1,2),(2,1);
UPDATE SERVICE_APPOINTMENT SET Status='CheckedIn',DropOffTime='2025-03-10 08:50:00' WHERE AppointmentID=1;
UPDATE SERVICE_APPOINTMENT SET Status='InProgress' WHERE AppointmentID=1;
INSERT INTO GIVEN_SERVICE (AppointmentID,ServiceNotes) VALUES (1,'Front brake wear confirmed; replaced pads and oil.');
INSERT INTO PERFORMS_TEST (AppointmentID,TestID,ActualLaborHours,ActualLaborRate,DiagnosticResults,Notes,IsAdditional) VALUES
(1,1,0.50,40.00,'Failed','Worn pads',0),(1,2,0.25,40.00,'Passed','Battery healthy',1);
INSERT INTO PERFORMS_REPLACEMENT (AppointmentID,ReplacementID,ActualLaborHours,ActualLaborRate,IsAdditional) VALUES
(1,1,0.50,40.00,0),(1,2,1.00,40.00,1);
UPDATE SERVICE_APPOINTMENT SET Status='Completed',PickUpTime='2025-03-10 11:00:00' WHERE AppointmentID=1;
CALL assert_integrity();
COMMIT;
