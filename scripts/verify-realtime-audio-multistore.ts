import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate runtime persistence to a disposable temp folder so live workspace data stays clean
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jemart-realtime-test-'));
process.env.RUNTIME_DATA_DIR = tmpDir;
process.env.RBAC_TEST_MODE = '1';

async function runSuite() {
  const { realtimeAudioNotificationService } = await import('../src/server/realtimeAudioNotificationService.ts');
  const { multiStoreFulfilmentService } = await import('../src/server/multiStoreFulfilmentService.ts');

  const results: Array<{ name: string; status: 'PASS' | 'FAIL'; detail?: string }> = [];
  const test = async (name: string, fn: () => Promise<void> | void) => {
    try {
      await fn();
      results.push({ name, status: 'PASS' });
      console.log(`  [PASS] ${name}`);
    } catch (err: any) {
      results.push({ name, status: 'FAIL', detail: err?.message || String(err) });
      console.error(`  [FAIL] ${name}: ${err?.message || err}`);
    }
  };

  const adminActor = { id: 'admin-1', name: 'Super Admin', role: 'super_admin' };
  const store1Actor = { id: 'mgr-1', name: 'Store 1 Mgr', role: 'store_manager', allowedStoreIds: ['S1'] };
  const store2Actor = { id: 'mgr-2', name: 'Store 2 Mgr', role: 'store_manager', allowedStoreIds: ['S2'] };
  const packer1Actor = { id: 'pkr-1', name: 'Packer Ravi', role: 'warehouse_staff', allowedStoreIds: ['S1'] };
  const packer2Actor = { id: 'pkr-2', name: 'Packer Amit', role: 'warehouse_staff', allowedStoreIds: ['S2'] };
  const relayRiderActor = { id: 'rider-relay-1', name: 'Relay Rider Sunil', role: 'delivery_staff' };
  const finalRiderActor = { id: 'rider-2', name: 'Final Rider Vikram', role: 'delivery_staff' };
  const customerActor = { id: 'cust-101', name: 'Aarav Sharma', role: 'customer' };

  const baseStores = [
    {
      storeId: 'S1',
      storeName: 'JEmart Hub Store 1',
      city: 'Palghar',
      pincode: '401209',
      serviceablePincodes: ['401209'],
      lat: 19.4184,
      lng: 72.8258,
      isOperating: true,
      capacityRemaining: 50,
      priorityRank: 1,
      isConsolidationHub: true,
    },
    {
      storeId: 'S2',
      storeName: 'JEmart Dark Store 2',
      city: 'Palghar',
      pincode: '401209',
      serviceablePincodes: ['401209'],
      lat: 19.425,
      lng: 72.815,
      isOperating: true,
      capacityRemaining: 50,
      priorityRank: 2,
    },
    {
      storeId: 'S3',
      storeName: 'JEmart Dark Store 3',
      city: 'Palghar',
      pincode: '401209',
      serviceablePincodes: ['401209'],
      lat: 19.435,
      lng: 72.81,
      isOperating: true,
      capacityRemaining: 50,
      priorityRank: 3,
    },
    {
      storeId: 'S4',
      storeName: 'JEmart Dark Store 4',
      city: 'Palghar',
      pincode: '401209',
      serviceablePincodes: ['401209'],
      lat: 19.442,
      lng: 72.82,
      isOperating: true,
      capacityRemaining: 50,
      priorityRank: 4,
    },
  ];

  const makeItem = (idx: number, qty = 1) => ({
    productId: `P${idx}`,
    sku: `SKU-P${idx}`,
    barcode: `89010000000${idx}`,
    productName: `Product ${idx}`,
    quantity: qty,
    unitPrice: 500,
    gstRate: 18,
  });

  const makeInv = (storeId: string, idx: number, onHand = 10) => ({
    storeId,
    productId: `P${idx}`,
    sku: `SKU-P${idx}`,
    barcode: `89010000000${idx}`,
    productName: `Product ${idx}`,
    unitPrice: 500,
    gstRate: 18,
    onHand,
    reserved: 0,
  });

  const resetAll = (inventory: ReturnType<typeof makeInv>[]) => {
    realtimeAudioNotificationService.resetForTests();
    multiStoreFulfilmentService.resetForTests({
      stores: baseStores,
      inventory,
      settings: {
        maxStoresPerFulfilment: 2,
        consolidationStoreId: 'S1',
        defaultStrategy: 'store_to_store_relay',
        relayFulfilmentEnabled: true,
        directCollectionEnabled: true,
        autoOrderSplittingEnabled: true,
      },
    });
  };

  console.log('\n=== SYSTEM A: REAL-TIME ORDER AUDIO NOTIFICATION TESTS ===');

  await test('A1-A5: End-to-end single-store audio workflow (Order -> Store -> Packer -> Counter -> Rider -> Pickup stops alert)', () => {
    resetAll([makeInv('S1', 1, 10)]);
    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'a1-order-1',
      customerId: customerActor.id,
      customerName: customerActor.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Nalasopara East',
      deliveryAddressLine: 'Flat 201',
      paymentMethod: 'UPI',
      items: [makeItem(1, 2)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const order = created.fulfilmentOrders[0];

    // Stage 1: Store S1 receives new_order alert; Store S2 receives ZERO
    const s1Alerts = realtimeAudioNotificationService.getPendingForViewer({
      userId: store1Actor.id,
      role: 'store_manager',
      storeIds: ['S1'],
    });
    const s2Alerts = realtimeAudioNotificationService.getPendingForViewer({
      userId: store2Actor.id,
      role: 'store_manager',
      storeIds: ['S2'],
    });
    assert.equal(s1Alerts.length, 1);
    assert.equal(s1Alerts[0].notificationType, 'new_order');
    assert.equal(s2Alerts.length, 0, 'Other store must NOT receive alerts for Store 1');

    // Stage 2: Store accepts & assigns packer -> Store alert stops, Packer alert fires
    const acc = multiStoreFulfilmentService.acceptStoreOrderAndAssignPacker({
      fulfilmentOrderId: order.id,
      storeId: 'S1',
      packerId: packer1Actor.id,
      packerName: packer1Actor.name,
      actor: store1Actor,
    });
    assert.equal(acc.ok, true);
    assert.equal(
      realtimeAudioNotificationService.getPendingForViewer({
        userId: store1Actor.id,
        role: 'store_manager',
        storeIds: ['S1'],
      }).length,
      0
    );
    const packerAlerts = realtimeAudioNotificationService.getPendingForViewer({
      userId: packer1Actor.id,
      role: 'warehouse_staff',
      storeIds: ['S1'],
    });
    assert.equal(packerAlerts.length, 1);
    assert.equal(packerAlerts[0].notificationType, 'packing_task');

    // Scan 2 units via server validation before sealing
    for (let i = 0; i < 2; i++) {
      const scan = multiStoreFulfilmentService.validatePackerBarcodeScan(
        {
          orderId: order.customerOrderId,
          fulfilmentOrderId: order.id,
          storeId: 'S1',
          packerId: packer1Actor.id,
          expectedSku: 'SKU-P1',
          expectedProductId: 'P1',
          scannedBarcode: '890100000001',
          requiredQuantity: 2,
          currentScannedQuantity: i,
        },
        packer1Actor
      );
      assert.equal(scan.scanResult, 'success');
    }

    // Stage 3: Complete packing -> Packer alert stops, Counter alert fires
    const packed = multiStoreFulfilmentService.completeStorePackingAndHandoverToCounter({
      fulfilmentOrderId: order.id,
      storeId: 'S1',
      packerId: packer1Actor.id,
      packerName: packer1Actor.name,
      actor: packer1Actor,
    });
    assert.equal(packed.ok, true);
    if (!packed.ok) return;
    const counterAlerts = realtimeAudioNotificationService.getPendingForViewer({
      userId: 'pos-1',
      role: 'pos_user',
      storeIds: ['S1'],
    });
    assert.equal(counterAlerts.some((a) => a.notificationType === 'ready_at_counter'), true);

    // Stage 4: Counter handover -> Counter alert stops, Rider pickup alert fires
    const handed = multiStoreFulfilmentService.confirmCounterHandover({
      fulfilmentOrderId: order.id,
      storeId: 'S1',
      assignedRiderId: finalRiderActor.id,
      assignedRiderName: finalRiderActor.name,
      actor: store1Actor,
    });
    assert.equal(handed.ok, true);
    const riderAlerts = realtimeAudioNotificationService.getPendingForViewer({
      userId: finalRiderActor.id,
      role: 'delivery_staff',
      storeIds: [],
    });
    assert.equal(riderAlerts.some((a) => a.notificationType === 'rider_pickup'), true);

    // Stage 5: Rider confirms pickup -> Rider alert stops immediately & moves to out_for_delivery
    const picked = multiStoreFulfilmentService.confirmFinalRiderPickup({
      fulfilmentOrderId: order.id,
      scannedPackageBarcodes: [packed.packageRecord.packageBarcode],
      actor: finalRiderActor,
    });
    assert.equal(picked.ok, true);
    if (!picked.ok) return;
    assert.equal(picked.order.workflowStatus, 'out_for_delivery');
    const riderAlertsAfter = realtimeAudioNotificationService.getPendingForViewer({
      userId: finalRiderActor.id,
      role: 'delivery_staff',
      storeIds: [],
    });
    assert.equal(riderAlertsAfter.length, 0);
  });

  await test('A6-A10: Deduplication by eventId, targeted acknowledgement, reconnect recovery & separate delivery vs playback telemetry', () => {
    resetAll([makeInv('S1', 1, 10)]);
    const e1 = realtimeAudioNotificationService.emitNotification({
      eventId: 'evt-unique-100',
      orderId: 'ORD-100',
      notificationType: 'new_order',
      targetRole: 'store',
      targetStoreId: 'S1',
      recipientLabel: 'Store 1',
      payload: { orderId: 'ORD-100', customerName: 'Test' },
    });
    const dup = realtimeAudioNotificationService.emitNotification({
      eventId: 'evt-unique-100',
      orderId: 'ORD-100',
      notificationType: 'new_order',
      targetRole: 'store',
      targetStoreId: 'S1',
      recipientLabel: 'Store 1',
      payload: { orderId: 'ORD-100', customerName: 'Test' },
    });
    assert.equal(e1.created, true);
    assert.equal(dup.created, false, 'Duplicate eventId must be deduplicated');

    const e2 = realtimeAudioNotificationService.emitNotification({
      eventId: 'evt-unique-101',
      orderId: 'ORD-101',
      notificationType: 'new_order',
      targetRole: 'store',
      targetStoreId: 'S1',
      recipientLabel: 'Store 1',
      payload: { orderId: 'ORD-101' },
    });

    // Separate delivery vs audio playback status
    realtimeAudioNotificationService.recordDeliveryAndPlayback({
      notificationIdOrEventId: e1.notification.id,
      markDelivered: true,
      audioPlaybackStatus: 'blocked_autoplay',
    });
    const hist1 = realtimeAudioNotificationService.listNotificationHistory({ orderId: 'ORD-100' });
    assert.ok(hist1.records[0].deliveredAt);
    assert.equal(hist1.records[0].audioPlaybackStatus, 'blocked_autoplay');

    // Acknowledge only e1 -> e2 remains pending for reconnect recovery
    realtimeAudioNotificationService.acknowledgeNotification({
      notificationIdOrEventId: e1.notification.id,
      actorId: store1Actor.id,
      actorName: store1Actor.name,
    });
    const pending = realtimeAudioNotificationService.getPendingForViewer({
      userId: store1Actor.id,
      role: 'store_manager',
      storeIds: ['S1'],
    });
    assert.equal(pending.length, 1);
    assert.equal(pending[0].id, e2.notification.id);
  });

  console.log('\n=== SYSTEM B: PACKER BARCODE SCAN AUDIO & VALIDATION TESTS ===');

  await test('B1-B5: Server validation for success, failed_decode, wrong_product, duplicate_scan & quantity_mismatch', () => {
    resetAll([makeInv('S1', 1, 10), makeInv('S1', 2, 10)]);
    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'b-scan-order',
      customerId: customerActor.id,
      customerName: customerActor.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Nalasopara',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 2)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const order = created.fulfilmentOrders[0];

    // 1. Failed decode
    const failed = multiStoreFulfilmentService.validatePackerBarcodeScan(
      {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        storeId: 'S1',
        packerId: packer1Actor.id,
        expectedSku: 'SKU-P1',
        expectedProductId: 'P1',
        scannedBarcode: '',
        decodeFailed: true,
        requiredQuantity: 2,
        currentScannedQuantity: 0,
      },
      packer1Actor
    );
    assert.equal(failed.scanResult, 'failed_decode');
    assert.equal(failed.audioCue, 'scan_failed');
    assert.equal(failed.updatedScannedQuantity, 0);

    // 2. Wrong product -> blocks increment and reports scanned vs expected product
    const wrong = multiStoreFulfilmentService.validatePackerBarcodeScan(
      {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        storeId: 'S1',
        packerId: packer1Actor.id,
        expectedSku: 'SKU-P1',
        expectedProductId: 'P1',
        scannedBarcode: '890100000002',
        requiredQuantity: 2,
        currentScannedQuantity: 0,
      },
      packer1Actor
    );
    assert.equal(wrong.scanResult, 'wrong_product');
    assert.equal(wrong.audioCue, 'wrong_product');
    assert.equal(wrong.updatedScannedQuantity, 0);
    assert.equal(wrong.scannedProductName, 'Product 2');
    assert.equal(wrong.expectedProductName, 'Product 1');

    // 3. Quantity mismatch (trying to increment by 5 when only 2 required) -> blocked without supervisor approval
    const mismatch = multiStoreFulfilmentService.validatePackerBarcodeScan(
      {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        storeId: 'S1',
        packerId: packer1Actor.id,
        expectedSku: 'SKU-P1',
        expectedProductId: 'P1',
        scannedBarcode: '890100000001',
        requiredQuantity: 2,
        currentScannedQuantity: 0,
        requestedIncrement: 5,
      },
      packer1Actor
    );
    assert.equal(mismatch.scanResult, 'quantity_mismatch');
    assert.equal(mismatch.audioCue, 'quantity_mismatch');
    assert.equal(mismatch.requiresSupervisorApproval, true);
    assert.equal(mismatch.updatedScannedQuantity, 0);

    // 4. Two valid scans -> completes quantity 2/2
    const ok1 = multiStoreFulfilmentService.validatePackerBarcodeScan(
      {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        storeId: 'S1',
        packerId: packer1Actor.id,
        expectedSku: 'SKU-P1',
        expectedProductId: 'P1',
        scannedBarcode: '890100000001',
        requiredQuantity: 2,
        currentScannedQuantity: 0,
      },
      packer1Actor
    );
    assert.equal(ok1.scanResult, 'success');
    assert.equal(ok1.updatedScannedQuantity, 1);

    const ok2 = multiStoreFulfilmentService.validatePackerBarcodeScan(
      {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        storeId: 'S1',
        packerId: packer1Actor.id,
        expectedSku: 'SKU-P1',
        expectedProductId: 'P1',
        scannedBarcode: '890100000001',
        requiredQuantity: 2,
        currentScannedQuantity: 1,
      },
      packer1Actor
    );
    assert.equal(ok2.scanResult, 'success');
    assert.equal(ok2.itemCompleted, true);
    assert.equal(ok2.updatedScannedQuantity, 2);

    // 5. Duplicate scan after completion -> duplicate_scan & no over-counting
    const dup = multiStoreFulfilmentService.validatePackerBarcodeScan(
      {
        orderId: order.customerOrderId,
        fulfilmentOrderId: order.id,
        storeId: 'S1',
        packerId: packer1Actor.id,
        expectedSku: 'SKU-P1',
        expectedProductId: 'P1',
        scannedBarcode: '890100000001',
        requiredQuantity: 2,
        currentScannedQuantity: 2,
      },
      packer1Actor
    );
    assert.equal(dup.scanResult, 'duplicate_scan');
    assert.equal(dup.audioCue, 'duplicate_scan');
    assert.equal(dup.updatedScannedQuantity, 2);
  });

  await test('B6: Non-admin blocked (403) from disabling critical warnings; admin permitted', () => {
    const denied = realtimeAudioNotificationService.updatePackerAudioSettings(
      { wrongProductWarningEnabled: false },
      { label: 'Packer', isAuthorizedAdmin: false }
    );
    assert.equal(denied.ok, false);
    if (!denied.ok) assert.equal(denied.status, 403);

    const allowed = realtimeAudioNotificationService.updatePackerAudioSettings(
      { wrongProductWarningEnabled: false },
      { label: 'Admin', isAuthorizedAdmin: true }
    );
    assert.equal(allowed.ok, true);
  });

  console.log('\n=== SYSTEM C: MULTI-STORE SPLITTING & RELAY DELIVERY TESTS (14 SCENARIOS) ===');

  await test('C1: 4 products in 1 store -> 1 single-store customer order', () => {
    resetAll([makeInv('S1', 1), makeInv('S1', 2), makeInv('S1', 3), makeInv('S1', 4)]);
    const preview = multiStoreFulfilmentService.previewAllocation({
      deliveryPincode: '401209',
      items: [makeItem(1), makeItem(2), makeItem(3), makeItem(4)],
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.totalSourceStores, 1);
    assert.equal(preview.totalCustomerOrders, 1);
    assert.equal(preview.isSplitOrder, false);
  });

  await test('C2: 4 products across 2 stores -> 1 combined customer order (max 2 source stores)', () => {
    resetAll([makeInv('S1', 1), makeInv('S1', 2), makeInv('S2', 3), makeInv('S2', 4)]);
    const preview = multiStoreFulfilmentService.previewAllocation({
      deliveryPincode: '401209',
      items: [makeItem(1), makeItem(2), makeItem(3), makeItem(4)],
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.totalSourceStores, 2);
    assert.equal(preview.totalCustomerOrders, 1);
    assert.equal(preview.plannedOrders[0].sourceStores.length, 2);
  });

  await test('C3: 4 products across 3 stores -> 2 customer orders (max 2 + 1 stores)', () => {
    resetAll([makeInv('S1', 1), makeInv('S1', 2), makeInv('S2', 3), makeInv('S3', 4)]);
    const preview = multiStoreFulfilmentService.previewAllocation({
      deliveryPincode: '401209',
      items: [makeItem(1), makeItem(2), makeItem(3), makeItem(4)],
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.totalSourceStores, 3);
    assert.equal(preview.totalCustomerOrders, 2);
    assert.equal(preview.isSplitOrder, true);
    assert.ok(preview.plannedOrders.every((p) => p.sourceStores.length <= 2));
  });

  await test('C4: 4 products across 4 stores -> 2 customer orders (2 + 2 stores, hard cap <= 2)', () => {
    resetAll([makeInv('S1', 1), makeInv('S2', 2), makeInv('S3', 3), makeInv('S4', 4)]);
    // Even if someone tries to raise maxStoresPerFulfilment above 2, server clamps to 2
    const clamped = multiStoreFulfilmentService.updateSettings({ maxStoresPerFulfilment: 4 as any }, 'test');
    assert.equal(clamped.maxStoresPerFulfilment, 2);

    const preview = multiStoreFulfilmentService.previewAllocation({
      deliveryPincode: '401209',
      items: [makeItem(1), makeItem(2), makeItem(3), makeItem(4)],
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.totalSourceStores, 4);
    assert.equal(preview.totalCustomerOrders, 2);
    assert.equal(preview.plannedOrders[0].sourceStores.length, 2);
    assert.equal(preview.plannedOrders[1].sourceStores.length, 2);
  });

  await test('C5: Insufficient inventory fails atomically with ZERO leaked reservations', () => {
    resetAll([makeInv('S1', 1, 5), makeInv('S2', 2, 1)]);
    const failed = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'c5-insuff',
      customerId: customerActor.id,
      customerName: customerActor.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Nalasopara',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 2), makeItem(2, 5)],
    });
    assert.equal(failed.ok, false);
    const inv = multiStoreFulfilmentService.getStoresAndInventory().inventory;
    assert.equal(inv.every((i) => i.reserved === 0), true, 'All reservations must roll back on failure');
  });

  await test('C6-C11: Full 2-store Relay workflow, handover refusal, relay failure, incomplete consolidation/pickup blocks, delivery-before-pickup block & OTP delivery', () => {
    resetAll([makeInv('S1', 1, 10), makeInv('S2', 2, 10)]);
    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'c6-relay-full',
      customerId: customerActor.id,
      customerName: customerActor.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Nalasopara East',
      deliveryAddressLine: 'Tower B',
      paymentMethod: 'UPI',
      preferredStrategy: 'store_to_store_relay',
      items: [makeItem(1, 1), makeItem(2, 1)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const order = created.fulfilmentOrders[0];
    assert.equal(order.strategy, 'store_to_store_relay');
    assert.equal(order.sourceStoreIds.length, 2);

    // Store isolation check: Store 2 staff cannot view Store 1 orders -> 403
    const deniedStore = multiStoreFulfilmentService.listFulfilmentOrdersForActor(store2Actor, { storeId: 'S1' });
    assert.equal(deniedStore.ok, false);
    if (!deniedStore.ok) assert.equal(deniedStore.status, 403);

    // Accept & pack at Store 1 and Store 2
    assert.equal(
      multiStoreFulfilmentService.acceptStoreOrderAndAssignPacker({
        fulfilmentOrderId: order.id,
        storeId: 'S1',
        packerId: packer1Actor.id,
        packerName: packer1Actor.name,
        actor: store1Actor,
      }).ok,
      true
    );
    assert.equal(
      multiStoreFulfilmentService.acceptStoreOrderAndAssignPacker({
        fulfilmentOrderId: order.id,
        storeId: 'S2',
        packerId: packer2Actor.id,
        packerName: packer2Actor.name,
        actor: store2Actor,
      }).ok,
      true
    );

    assert.equal(
      multiStoreFulfilmentService.validatePackerBarcodeScan(
        {
          orderId: order.customerOrderId,
          fulfilmentOrderId: order.id,
          storeId: 'S1',
          packerId: packer1Actor.id,
          expectedSku: 'SKU-P1',
          expectedProductId: 'P1',
          scannedBarcode: '890100000001',
          requiredQuantity: 1,
          currentScannedQuantity: 0,
        },
        packer1Actor
      ).scanResult,
      'success'
    );
    assert.equal(
      multiStoreFulfilmentService.validatePackerBarcodeScan(
        {
          orderId: order.customerOrderId,
          fulfilmentOrderId: order.id,
          storeId: 'S2',
          packerId: packer2Actor.id,
          expectedSku: 'SKU-P2',
          expectedProductId: 'P2',
          scannedBarcode: '890100000002',
          requiredQuantity: 1,
          currentScannedQuantity: 0,
        },
        packer2Actor
      ).scanResult,
      'success'
    );

    const p1 = multiStoreFulfilmentService.completeStorePackingAndHandoverToCounter({
      fulfilmentOrderId: order.id,
      storeId: 'S1',
      packerId: packer1Actor.id,
      packerName: packer1Actor.name,
      actor: packer1Actor,
    });
    const p2 = multiStoreFulfilmentService.completeStorePackingAndHandoverToCounter({
      fulfilmentOrderId: order.id,
      storeId: 'S2',
      packerId: packer2Actor.id,
      packerName: packer2Actor.name,
      actor: packer2Actor,
    });
    assert.equal(p1.ok && p2.ok, true);
    if (!p1.ok || !p2.ok) return;

    // Store refuses handover test (S2 refuses, then packer re-hands over)
    const refused = multiStoreFulfilmentService.confirmCounterHandover({
      fulfilmentOrderId: order.id,
      storeId: 'S2',
      refuse: true,
      refusalReason: 'Damaged seal',
      actor: store2Actor,
    });
    assert.equal(refused.ok, true);
    // Re-seal & confirm both counters
    multiStoreFulfilmentService.completeStorePackingAndHandoverToCounter({
      fulfilmentOrderId: order.id,
      storeId: 'S2',
      packerId: packer2Actor.id,
      packerName: packer2Actor.name,
      actor: packer2Actor,
    });
    const h1 = multiStoreFulfilmentService.confirmCounterHandover({
      fulfilmentOrderId: order.id,
      storeId: 'S1',
      actor: store1Actor,
    });
    const h2 = multiStoreFulfilmentService.confirmCounterHandover({
      fulfilmentOrderId: order.id,
      storeId: 'S2',
      actor: store2Actor,
    });
    assert.equal(h1.ok && h2.ok, true);
    const relayTask = (h2.ok && h2.relayTask) || (h1.ok && h1.relayTask);
    assert.ok(relayTask, 'Relay task must be generated for 2-store relay order');

    // Final rider must NOT see unconsolidated relay order yet
    const prematureFinalList = multiStoreFulfilmentService.listFulfilmentOrdersForActor(finalRiderActor, {
      mode: 'final_rider',
    });
    assert.equal(prematureFinalList.ok, true);
    if (prematureFinalList.ok) {
      assert.equal(prematureFinalList.orders.length, 0, 'Final rider must not see unconsolidated orders');
    }

    // Relay rider accepts, reports collection failure, then re-accepts cleanly
    assert.equal(
      multiStoreFulfilmentService.acceptRelayTask({
        relayTaskId: relayTask.id,
        riderId: relayRiderActor.id,
        riderName: relayRiderActor.name,
        actor: relayRiderActor,
      }).ok,
      true
    );
    const failRep = multiStoreFulfilmentService.reportRelayCollectionFailure({
      relayTaskId: relayTask.id,
      reason: 'Traffic blockage',
      actor: relayRiderActor,
    });
    assert.equal(failRep.ok, true);
    assert.equal(
      multiStoreFulfilmentService.acceptRelayTask({
        relayTaskId: relayTask.id,
        riderId: relayRiderActor.id,
        riderName: relayRiderActor.name,
        actor: relayRiderActor,
      }).ok,
      true
    );

    // Relay rider collects package 1 & duplicate scan is blocked (409)
    const c1 = multiStoreFulfilmentService.relayRiderScanCollectPackage({
      relayTaskId: relayTask.id,
      packageBarcode: p1.packageRecord.packageBarcode,
      actor: relayRiderActor,
    });
    assert.equal(c1.ok, true);
    const c1Dup = multiStoreFulfilmentService.relayRiderScanCollectPackage({
      relayTaskId: relayTask.id,
      packageBarcode: p1.packageRecord.packageBarcode,
      actor: relayRiderActor,
    });
    assert.equal(c1Dup.ok, false);
    if (!c1Dup.ok) assert.equal(c1Dup.status, 409);

    const c2 = multiStoreFulfilmentService.relayRiderScanCollectPackage({
      relayTaskId: relayTask.id,
      packageBarcode: p2.packageRecord.packageBarcode,
      actor: relayRiderActor,
    });
    assert.equal(c2.ok, true);

    // Incomplete consolidation verification (only 1 of 2 packages scanned) -> BLOCKED (409)
    const incVerify = multiStoreFulfilmentService.verifyConsolidationHandover({
      relayTaskId: relayTask.id,
      scannedPackageBarcodes: [p1.packageRecord.packageBarcode],
      actor: store1Actor,
    });
    assert.equal(incVerify.ok, false);
    if (!incVerify.ok) {
      assert.equal(incVerify.status, 409);
      assert.equal(incVerify.missingPackageIds?.length, 1);
    }

    // Complete consolidation verification (both packages scanned) -> Ready for Final Rider
    const fullVerify = multiStoreFulfilmentService.verifyConsolidationHandover({
      relayTaskId: relayTask.id,
      scannedPackageBarcodes: [p1.packageRecord.packageBarcode, p2.packageRecord.packageBarcode],
      assignedFinalRiderId: finalRiderActor.id,
      assignedFinalRiderName: finalRiderActor.name,
      actor: store1Actor,
    });
    assert.equal(fullVerify.ok, true);

    // Delivery before pickup confirmation -> STRICTLY BLOCKED (409)
    const deliverBeforePickup = multiStoreFulfilmentService.confirmFinalDelivery({
      fulfilmentOrderId: order.id,
      deliveryOtp: order.deliveryOtp,
      actor: finalRiderActor,
    });
    assert.equal(deliverBeforePickup.ok, false);
    if (!deliverBeforePickup.ok) assert.equal(deliverBeforePickup.status, 409);

    // Incomplete final rider pickup (1 of 2 packages) -> BLOCKED (409)
    const incPickup = multiStoreFulfilmentService.confirmFinalRiderPickup({
      fulfilmentOrderId: order.id,
      scannedPackageBarcodes: [p1.packageRecord.packageBarcode],
      actor: finalRiderActor,
    });
    assert.equal(incPickup.ok, false);
    if (!incPickup.ok) assert.equal(incPickup.status, 409);

    // Complete final rider pickup (both packages) -> out_for_delivery -> valid OTP -> delivered
    const fullPickup = multiStoreFulfilmentService.confirmFinalRiderPickup({
      fulfilmentOrderId: order.id,
      scannedPackageBarcodes: [p1.packageRecord.packageBarcode, p2.packageRecord.packageBarcode],
      actor: finalRiderActor,
    });
    assert.equal(fullPickup.ok, true);
    const delivered = multiStoreFulfilmentService.confirmFinalDelivery({
      fulfilmentOrderId: order.id,
      deliveryOtp: order.deliveryOtp,
      actor: finalRiderActor,
    });
    assert.equal(delivered.ok, true);
    if (delivered.ok) assert.equal(delivered.order.workflowStatus, 'delivered');
  });

  await test('C12-C14: Independent split-order cancellation, sibling untouched, duplicate payment & duplicate refund prevention', () => {
    resetAll([makeInv('S1', 1, 10), makeInv('S2', 2, 10), makeInv('S3', 3, 10)]);
    const first = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'dup-pay-key-777',
      customerId: customerActor.id,
      customerName: customerActor.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Nalasopara',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 1), makeItem(2, 1), makeItem(3, 1)],
    });
    const retry = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'dup-pay-key-777',
      customerId: customerActor.id,
      customerName: customerActor.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Nalasopara',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 1), makeItem(2, 1), makeItem(3, 1)],
    });
    assert.equal(first.ok && retry.ok, true);
    if (!first.ok || !retry.ok) return;
    assert.equal(retry.deduplicated, true, 'Duplicate payment idempotencyKey must not create duplicate orders');
    assert.equal(first.fulfilmentOrders.length, 2);

    const [ordA, ordB] = first.fulfilmentOrders;
    // Cancel Order A only -> Order B stays placed & untouched
    const cancel1 = multiStoreFulfilmentService.cancelFulfilmentOrder({
      fulfilmentOrderId: ordA.id,
      reason: 'Customer changed mind on delivery 1',
      actor: customerActor,
    });
    assert.equal(cancel1.ok, true);
    if (!cancel1.ok) return;
    assert.equal(cancel1.deduplicatedRefund, false);
    assert.ok(cancel1.refundAmount > 0);

    // Duplicate cancel/refund request -> deduplicatedRefund === true
    const cancelDup = multiStoreFulfilmentService.cancelFulfilmentOrder({
      fulfilmentOrderId: ordA.id,
      reason: 'Duplicate refund click',
      actor: customerActor,
    });
    assert.equal(cancelDup.ok, true);
    if (cancelDup.ok) assert.equal(cancelDup.deduplicatedRefund, true);

    // Verify sibling Order B is completely unaffected
    const listAfter = multiStoreFulfilmentService.listFulfilmentOrdersForActor(adminActor);
    assert.equal(listAfter.ok, true);
    if (listAfter.ok) {
      const sibling = listAfter.orders.find((o) => o.id === ordB.id);
      assert.equal(sibling?.workflowStatus, 'placed');
    }

    // Verify analytics KPIs compute cleanly
    const analytics = multiStoreFulfilmentService.getAnalyticsReport();
    assert.equal(analytics.totalSplitOrderGroups, 1);
    assert.equal(analytics.customerFacingOrdersGenerated, 2);
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} test groups passed.`);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  if (failed.length > 0) {
    process.exit(1);
  }
}

void runSuite();
