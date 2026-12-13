from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from conftest import authenticated_client, data

SALE = dict(VID=3, Buyers=[1,2], SaleDate='2025-06-01', SoldPrice='20000', LicensePlate='NEW-SALE', State='Amman')


def test_sale_captures_cost_and_all_buyers(client, sql):
    sale = data(client.post('/api/sales', json=SALE))
    assert sale['DealerCost'] == '18000.00'
    assert len(sql('SELECT * FROM MAKES WHERE VID=3')) == 2
    assert len(sql('SELECT * FROM OWNS WHERE VID=3')) == 2
    assert sql('SELECT * FROM INVENTORY WHERE VID=3') == []
    assert data(client.get('/api/sales/3/1'))['SoldPrice'] == '20000.00'
    assert client.post('/api/sales', json=SALE).status_code == 409


def test_below_cost_is_allowed(client):
    assert data(client.post('/api/sales', json=dict(SALE, SoldPrice='1000')))['SoldPrice'] == '1000.00'


def test_failed_sale_rolls_back_every_table(client, sql):
    for changes in ({'Buyers':[]}, {'Buyers':[1,999]}, {'SoldPrice':'-1'}, {'Buyers':[1,1]}, {'DealerCost':0}):
        assert client.post('/api/sales', json=dict(SALE, **changes)).status_code in (400,404)
        assert len(sql('SELECT * FROM INVENTORY WHERE VID=3')) == 1
        assert sql('SELECT * FROM PURCHASE WHERE VID=3') == []
        assert sql('SELECT * FROM CUSTOMER_OWNED WHERE VID=3') == []
    sql("CREATE TRIGGER fail_sale BEFORE INSERT ON PURCHASE FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Injected test failure'")
    try:
        assert client.post('/api/sales', json=SALE).status_code == 409
        assert len(sql('SELECT * FROM INVENTORY WHERE VID=3')) == 1
        assert sql('SELECT * FROM CUSTOMER_OWNED WHERE VID=3') == []
    finally:
        sql('DROP TRIGGER fail_sale')


def test_concurrent_sale_only_one_commits(app, sql):
    barrier = Barrier(2)
    def attempt(_):
        with authenticated_client(app) as client:
            barrier.wait(timeout=10)
            return client.post('/api/sales', json=SALE).status_code
    with ThreadPoolExecutor(max_workers=2) as executor:
        codes = list(executor.map(attempt, range(2)))
    assert sorted(codes) == [201,409]
    assert len(sql('SELECT * FROM PURCHASE WHERE VID=3')) == 1
    assert len(sql('SELECT * FROM MAKES WHERE VID=3')) == 2
