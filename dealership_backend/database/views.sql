CREATE VIEW sale_profit AS
SELECT VID,PurchaseID,SaleDate,SoldPrice,DealerCost,SoldPrice-DealerCost AS Profit FROM PURCHASE;

CREATE VIEW service_costs AS
SELECT g.AppointmentID,
    COALESCE(t.TestLaborCost,0) AS TestLaborCost,
    COALESCE(r.ReplacementLaborCost,0) AS ReplacementLaborCost,
    COALESCE(p.PartsCost,0) AS PartsCost,
    COALESCE(t.TestLaborCost,0)+COALESCE(r.ReplacementLaborCost,0) AS LaborCost,
    COALESCE(t.TestLaborCost,0)+COALESCE(r.ReplacementLaborCost,0)+COALESCE(p.PartsCost,0) AS TotalServiceCost
FROM GIVEN_SERVICE g
LEFT JOIN (SELECT AppointmentID,SUM(ActualLaborHours*ActualLaborRate) AS TestLaborCost
    FROM PERFORMS_TEST GROUP BY AppointmentID) t ON t.AppointmentID=g.AppointmentID
LEFT JOIN (SELECT AppointmentID,SUM(ActualLaborHours*ActualLaborRate) AS ReplacementLaborCost
    FROM PERFORMS_REPLACEMENT GROUP BY AppointmentID) r ON r.AppointmentID=g.AppointmentID
LEFT JOIN (SELECT r.AppointmentID,SUM(p.Quantity*p.PriceCharged) AS PartsCost
    FROM PERFORMS_REPLACEMENT r JOIN PART p ON p.ReplacementID=r.ReplacementID
    GROUP BY r.AppointmentID) p ON p.AppointmentID=g.AppointmentID;

CREATE VIEW customer_spending AS
SELECT c.CustomerID,c.FirstName,c.LastName,
    COALESCE(p.PurchaseSpending,0) AS PurchaseSpending,
    COALESCE(s.ServiceSpending,0) AS ServiceSpending,
    COALESCE(p.PurchaseSpending,0)+COALESCE(s.ServiceSpending,0) AS TotalSpending
FROM CUSTOMER c
LEFT JOIN (SELECT m.CustomerID,SUM(p.SoldPrice/b.Buyers) AS PurchaseSpending
    FROM MAKES m JOIN PURCHASE p ON p.VID=m.VID AND p.PurchaseID=m.PurchaseID
    JOIN (SELECT VID,PurchaseID,COUNT(*) AS Buyers FROM MAKES GROUP BY VID,PurchaseID) b
    ON b.VID=m.VID AND b.PurchaseID=m.PurchaseID GROUP BY m.CustomerID) p ON p.CustomerID=c.CustomerID
LEFT JOIN (SELECT a.CustomerID,SUM(s.TotalServiceCost) AS ServiceSpending
    FROM SERVICE_APPOINTMENT a JOIN service_costs s ON s.AppointmentID=a.AppointmentID
    WHERE a.Status='Completed' GROUP BY a.CustomerID) s ON s.CustomerID=c.CustomerID;

CREATE VIEW appointment_durations AS
SELECT AppointmentID,DropOffTime,PickUpTime,
    TIMESTAMPDIFF(MINUTE,DropOffTime,PickUpTime) AS DurationMinutes FROM SERVICE_APPOINTMENT;

CREATE VIEW customer_vehicle_counts AS
SELECT c.CustomerID,c.FirstName,c.LastName,COUNT(o.VID) AS VehicleCount
FROM CUSTOMER c LEFT JOIN OWNS o ON o.CustomerID=c.CustomerID GROUP BY c.CustomerID;

CREATE VIEW failed_test_replacements AS
SELECT t.AppointmentID,t.TestID,t.DiagnosticResults,f.ReplacementID,
    EXISTS (SELECT 1 FROM PERFORMS_REPLACEMENT p WHERE p.AppointmentID=t.AppointmentID AND p.ReplacementID=f.ReplacementID) AS IsPerformed
FROM PERFORMS_TEST t JOIN FAILURE_REQUIRES f ON f.TestID=t.TestID WHERE t.DiagnosticResults='Failed';
