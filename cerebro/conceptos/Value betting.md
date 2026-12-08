# Value betting

Lo que usa el [[Analista de apuestas]] para decidir:
- **Quitar el margen (devig, método Power):** de las cuotas de la casa (referencia Pinnacle) saca la probabilidad justa. `cuotas.devig_power`.
- **Anclaje:** la probabilidad de la IA no puede alejarse de la justa más que un desvío según la fuerza de las noticias (0,02 sin noticias … 0,065 con noticias fuertes; 0,015 sin búsqueda web). `formato._anclar`.
- **Valor (EV):** `probabilidad × cuota − 1`. BUENA si ≥ 3 % con mercado (5 % sin mercado) y confianza ≥ 5.
- **Stake:** 1/4 de Kelly, 1u = 1 % de la banca, tope 3u (1,5u si cuota > 4), mitad si confianza ≤ 5, en medias unidades. `formato.calcular_stake`.
Todo esto tiene tests en `bots/analista_apuestas/tests/test_matematica.py`.
