DELIMITER $$
CREATE PROCEDURE assert_integrity()
SQL SECURITY INVOKER
READS SQL DATA
BEGIN
    IF EXISTS (SELECT 1 FROM CUSTOMER_OWNED c WHERE NOT EXISTS (SELECT 1 FROM OWNS o WHERE o.VID=c.VID)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Customer-owned vehicles require at least one owner';
    END IF;
    IF EXISTS (SELECT 1 FROM PURCHASE p WHERE NOT EXISTS (SELECT 1 FROM MAKES m WHERE m.VID=p.VID AND m.PurchaseID=p.PurchaseID)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Purchases require at least one buyer';
    END IF;
    IF EXISTS (SELECT 1 FROM SERVICE_PACKAGE s WHERE NOT EXISTS (SELECT 1 FROM CONTAINS c WHERE c.PackageID=s.PackageID) AND NOT EXISTS (SELECT 1 FROM REQUIRES r WHERE r.PackageID=s.PackageID)) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Service packages require at least one task';
    END IF;
    IF EXISTS (SELECT 1 FROM CUSTOMER_OWNED c JOIN INVENTORY i ON i.VID=c.VID) THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Vehicle subtypes are disjoint';
    END IF;
END$$

CREATE PROCEDURE required_replacements(IN appointment_id INT)
SQL SECURITY INVOKER
READS SQL DATA
BEGIN
    SELECT DISTINCT f.ReplacementID, r.ReplacementName,
        EXISTS (SELECT 1 FROM PERFORMS_REPLACEMENT p WHERE p.AppointmentID=appointment_id AND p.ReplacementID=f.ReplacementID) AS IsPerformed
    FROM PERFORMS_TEST t
    JOIN FAILURE_REQUIRES f ON f.TestID=t.TestID
    JOIN PART_REPLACEMENT r ON r.ReplacementID=f.ReplacementID
    WHERE t.AppointmentID=appointment_id AND t.DiagnosticResults='Failed';
END$$
DELIMITER ;
