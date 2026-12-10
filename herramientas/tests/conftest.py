def pytest_configure(config):
    config.addinivalue_line("markers", "pytest_de_verdad: el test corre pytest de verdad en la copia de prueba")
