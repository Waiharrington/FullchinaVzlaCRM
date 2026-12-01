-- El lote "Porcionamiento: P Agridulce porción" del 2026-11-27 (35 porciones)
-- se registró sin ingrediente de salida: descontó 6 kg de Pechuga pollo del
-- almacén pero no sumó las porciones al Food Truck. Se enlaza al ingrediente
-- "Pollo Agridulce" (und) y se agrega su salida de producción (append-only).
-- El lote del 2026-09-10 ya fue corregido manualmente y no se toca.
BEGIN;

UPDATE fullchinavzla.preparation_batches pb
   SET output_ingredient_id = i.id
  FROM fullchinavzla.ingredients i
 WHERE pb.id = '802de84d-0b7f-48c3-95cf-fc985dc5cf77'
   AND i.id = '5cb610b8-70a4-48da-b4e3-e023e202d285'
   AND pb.output_ingredient_id IS NULL;

INSERT INTO fullchinavzla.stock_movements (
  ingredient_id, quantity, unit_id, movement_type, reference_type, reference_id,
  stock_location, notes, created_by
)
SELECT pb.output_ingredient_id, pb.quantity_produced, i.unit_id, 'production_output',
       'preparation_batch', pb.id, 'operational',
       'Porciones producidas (corrección de lote sin salida)', pb.created_by
  FROM fullchinavzla.preparation_batches pb
  JOIN fullchinavzla.ingredients i ON i.id = pb.output_ingredient_id
 WHERE pb.id = '802de84d-0b7f-48c3-95cf-fc985dc5cf77'
   AND NOT EXISTS (
     SELECT 1 FROM fullchinavzla.stock_movements sm
      WHERE sm.reference_type = 'preparation_batch' AND sm.reference_id = pb.id
        AND sm.movement_type = 'production_output'
   );

COMMIT;
