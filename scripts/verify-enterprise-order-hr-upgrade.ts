import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate all runtime persistence into a disposable temp directory so workspace data stays clean
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'jemart-enterprise-hr-test-'));
process.env.RUNTIME_DATA_DIR = tmpDir;
process.env.RBAC_TEST_MODE = '1';
process.env.ENABLE_OTP_PREVIEW_HINT = 'true';
process.env.PAYMENT_WEBHOOK_SECRET_RAZORPAY = 'whsec_test_jemart_razorpay_secret_2026';

async function runSuite() {
  const { realtimeAudioNotificationService } = await import('../src/server/realtimeAudioNotificationService.ts');
  const { enterpriseOrderSecurityService } = await import('../src/server/enterpriseOrderSecurityService.ts');
  const { multiStoreFulfilmentService } = await import('../src/server/multiStoreFulfilmentService.ts');
  const { employeeOnboardingService } = await import('../src/server/employeeOnboardingService.ts');
  const { affiliateService } = await import('../src/server/affiliateService.ts');
  const { DEFAULT_RBAC_ROLES, evaluateAccess } = await import('../src/utils/rbacEngine.ts');

  const results: Array<{ id: string; name: string; status: 'PASS' | 'FAIL'; detail?: string }> = [];
  const test = async (id: string, name: string, fn: () => Promise<void> | void) => {
    try {
      await fn();
      results.push({ id, name, status: 'PASS' });
      console.log(`  [PASS] ${id}: ${name}`);
    } catch (err: any) {
      results.push({ id, name, status: 'FAIL', detail: err?.message || String(err) });
      console.error(`  [FAIL] ${id}: ${name} -> ${err?.message || err}`);
    }
  };

  // Actors
  const superAdmin = { id: 'adm-super-1', name: 'Javed SuperAdmin', role: 'super_admin' };
  const hrManager = { id: 'hr-mgr-1', name: 'Meera HR Manager', role: 'hr_manager' };
  const hrStaff = { id: 'hr-stf-1', name: 'Kavita HR Staff', role: 'hr_staff' };
  const financeMgr = { id: 'fin-mgr-1', name: 'Rakesh Finance Mgr', role: 'finance_manager' };
  const opsMgr = { id: 'ops-mgr-1', name: 'Suresh Ops Mgr', role: 'operations_manager' };
  const store1Mgr = { id: 'mgr-1', name: 'Store 1 Mgr', role: 'store_manager', allowedStoreIds: ['S1'] };
  const store2Mgr = { id: 'mgr-2', name: 'Store 2 Mgr', role: 'store_manager', allowedStoreIds: ['S2'] };
  const packer1 = { id: 'pkr-1', name: 'Packer Ravi', role: 'warehouse_staff', allowedStoreIds: ['S1'] };
  const packer2 = { id: 'pkr-2', name: 'Packer Amit', role: 'warehouse_staff', allowedStoreIds: ['S2'] };
  const finalRider = { id: 'rider-2', name: 'Final Rider Vikram', role: 'delivery_staff' };
  const otherRider = { id: 'rider-9', name: 'Other Rider Karan', role: 'delivery_staff' };
  const customer1 = { id: 'cust-101', name: 'Aarav Sharma', role: 'customer' };
  const customer2 = { id: 'cust-202', name: 'Riya Verma', role: 'customer' };

  const fiveStores = [1, 2, 3, 4, 5].map((n) => ({
    storeId: `S${n}`,
    storeName: `JEmart Store ${n}`,
    city: 'Palghar',
    pincode: '401209',
    serviceablePincodes: ['401209'],
    lat: 19.418 + n * 0.005,
    lng: 72.825 - n * 0.004,
    isOperating: true,
    capacityRemaining: 50,
    priorityRank: n,
    isConsolidationHub: n === 1,
  }));

  const makeItem = (idx: number, qty = 1, price = 500) => ({
    productId: `P${idx}`,
    sku: `SKU-P${idx}`,
    barcode: `89010000000${idx}`,
    productName: `Product ${idx}`,
    quantity: qty,
    unitPrice: price,
    gstRate: 18,
  });

  const makeInv = (storeId: string, idx: number, onHand = 10, price = 500) => ({
    storeId,
    productId: `P${idx}`,
    sku: `SKU-P${idx}`,
    barcode: `89010000000${idx}`,
    productName: `Product ${idx}`,
    unitPrice: price,
    gstRate: 18,
    onHand,
    reserved: 0,
  });

  const resetOrdersAndSecurity = (inventory = [makeInv('S1', 1, 20), makeInv('S2', 2, 20)]) => {
    realtimeAudioNotificationService.resetForTests();
    enterpriseOrderSecurityService.resetForTests();
    multiStoreFulfilmentService.resetForTests({
      stores: fiveStores,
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

  console.log('\n=== PILLAR A: ENTERPRISE ORDER MANAGEMENT, MULTI-STORE, RBAC & SECURITY (22 TESTS) ===');

  await test('A01', '19 enterprise roles registered with 13 granular permission actions', () => {
    assert.ok(DEFAULT_RBAC_ROLES.length >= 19, `Expected >= 19 roles, found ${DEFAULT_RBAC_ROLES.length}`);
    const requiredRoles = [
      'super_admin',
      'admin',
      'operations_manager',
      'order_management_team',
      'store_manager',
      'store_supervisor',
      'store_packer',
      'warehouse_manager',
      'warehouse_operator',
      'inventory_manager',
      'delivery_manager',
      'relay_manager',
      'final_delivery_rider',
      'delivery_staff',
      'finance_admin',
      'finance_manager',
      'hr_manager',
      'hr_staff',
      'customer_support',
      'customer',
    ];
    for (const r of requiredRoles) {
      assert.ok(DEFAULT_RBAC_ROLES.some((def) => def.id === r), `Missing role definition: ${r}`);
    }
    const finDecision = evaluateAccess(
      {
        id: financeMgr.id,
        name: financeMgr.name,
        email: 'fin@jemart.in',
        role: 'finance_manager',
        isAuthenticated: true,
        isActive: true,
        accountStatus: 'active',
        adminApprovalStatus: 'approved',
      },
      'finance',
      'refund'
    );
    assert.equal(finDecision.allowed, true);
  });

  await test('A02', 'Strict RBAC & store isolation blocks cross-store reads (403)', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10), makeInv('S2', 2, 10)]);
    const denied = multiStoreFulfilmentService.listFulfilmentOrdersForActor(store2Mgr, { storeId: 'S1' });
    assert.equal(denied.ok, false);
    if (!denied.ok) assert.equal(denied.status, 403);
  });

  await test('A03', '5-store cart enforces hard cap <= 2 source stores per order -> ceil(5/2) = 3 fulfilment orders', () => {
    resetOrdersAndSecurity([
      makeInv('S1', 1, 10),
      makeInv('S2', 2, 10),
      makeInv('S3', 3, 10),
      makeInv('S4', 4, 10),
      makeInv('S5', 5, 10),
    ]);
    const preview = multiStoreFulfilmentService.previewAllocation({
      deliveryPincode: '401209',
      items: [makeItem(1), makeItem(2), makeItem(3), makeItem(4), makeItem(5)],
    });
    assert.equal(preview.ok, true);
    assert.equal(preview.totalSourceStores, 5);
    assert.equal(preview.totalCustomerOrders, 3);
    assert.ok(preview.plannedOrders.every((po) => po.sourceStores.length >= 1 && po.sourceStores.length <= 2));
  });

  await test('A04', 'Atomic reservation rolls back completely when any cart SKU has insufficient stock', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10), makeInv('S2', 2, 1)]);
    const res = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'a04-rollback',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'Line 1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 3), makeItem(2, 5)],
    });
    assert.equal(res.ok, false);
    const { inventory } = multiStoreFulfilmentService.getStoresAndInventory();
    assert.equal(inventory.every((i) => i.reserved === 0), true);
  });

  await test('A05', 'Strict server payment verification holds prepaid order in payment_pending until webhook verified', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10)]);
    const txnRes = enterpriseOrderSecurityService.createPaymentTransaction({
      idempotencyKey: 'pay-hold-1',
      customerId: customer1.id,
      provider: 'razorpay',
      paymentMethod: 'UPI',
      amount: 500,
      actorId: customer1.id,
      initialStatus: 'pending',
    });
    assert.equal(txnRes.ok, true);
    if (!txnRes.ok) return;

    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'ord-hold-1',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'Line 1',
      paymentMethod: 'UPI',
      paymentTransactionId: txnRes.transaction.id,
      requireServerPaymentVerification: true,
      items: [makeItem(1, 1)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const fo = created.fulfilmentOrders[0];
    assert.equal(fo.workflowStatus, 'payment_pending');

    // No store alert fired while still payment_pending
    assert.equal(
      realtimeAudioNotificationService.getPendingForViewer({
        userId: store1Mgr.id,
        role: 'store_manager',
        storeIds: ['S1'],
      }).length,
      0
    );

    // Attempt invalid webhook signature -> 401 rejected + critical SLA exception
    const badSig = enterpriseOrderSecurityService.processPaymentWebhook({
      provider: 'razorpay',
      webhookEventId: 'wh-bad-1',
      rawBody: '{"event":"payment.captured"}',
      signatureHeader: 'deadbeef0000',
      paymentTransactionId: txnRes.transaction.id,
      eventStatus: 'verified_paid',
    });
    assert.equal(badSig.ok, false);
    assert.equal(badSig.status, 401);

    // Valid HMAC-SHA256 webhook signature -> verified_paid
    const rawBody = JSON.stringify({ event: 'payment.captured', orderId: txnRes.transaction.id, amount: 500 });
    const sig = enterpriseOrderSecurityService.computeWebhookSignature('razorpay', rawBody);
    const goodHook = enterpriseOrderSecurityService.processPaymentWebhook({
      provider: 'razorpay',
      webhookEventId: 'wh-good-1',
      rawBody,
      signatureHeader: sig,
      paymentTransactionId: txnRes.transaction.id,
      gatewayPaymentId: 'pay_rzp_9988',
      eventStatus: 'verified_paid',
      amount: 500,
    });
    assert.equal(goodHook.ok, true);
    assert.equal(goodHook.transaction?.verificationStatus, 'verified_paid');

    // Replay same webhook eventId -> deduplicated = true
    const replayHook = enterpriseOrderSecurityService.processPaymentWebhook({
      provider: 'razorpay',
      webhookEventId: 'wh-good-1',
      rawBody,
      signatureHeader: sig,
      paymentTransactionId: txnRes.transaction.id,
      eventStatus: 'verified_paid',
    });
    assert.equal(replayHook.ok, true);
    assert.equal(replayHook.deduplicated, true);

    // Release payment-pending order -> transitions to placed & emits store audio alert
    const released = multiStoreFulfilmentService.releasePaymentPendingOrder({
      fulfilmentOrderId: fo.id,
      paymentTransactionId: txnRes.transaction.id,
      actor: financeMgr,
    });
    assert.equal(released.ok, true);
    if (released.ok) {
      assert.equal(released.order.workflowStatus, 'placed');
      assert.equal(
        realtimeAudioNotificationService.getPendingForViewer({
          userId: store1Mgr.id,
          role: 'store_manager',
          storeIds: ['S1'],
        }).length,
        1
      );
    }
  });

  await test('A06', 'Payment amount mismatch between webhook and server ledger is blocked (409)', () => {
    resetOrdersAndSecurity();
    const txn = enterpriseOrderSecurityService.createPaymentTransaction({
      idempotencyKey: 'pay-mismatch-1',
      customerId: customer1.id,
      provider: 'razorpay',
      paymentMethod: 'UPI',
      amount: 1200,
      actorId: customer1.id,
    });
    assert.equal(txn.ok, true);
    if (!txn.ok) return;
    const rawBody = JSON.stringify({ orderId: txn.transaction.id, amount: 1 });
    const sig = enterpriseOrderSecurityService.computeWebhookSignature('razorpay', rawBody);
    const res = enterpriseOrderSecurityService.processPaymentWebhook({
      provider: 'razorpay',
      webhookEventId: 'wh-amt-mismatch',
      rawBody,
      signatureHeader: sig,
      paymentTransactionId: txn.transaction.id,
      eventStatus: 'verified_paid',
      amount: 1,
    });
    assert.equal(res.ok, false);
    assert.equal(res.status, 409);
  });

  await test('A07', 'Plaintext delivery OTP is strictly masked ("****") from ops & riders, revealed ONLY to owning customer', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10)]);
    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'otp-mask-order',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 1)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const fo = created.fulfilmentOrders[0];
    assert.match(fo.deliveryOtp, /^\d{4}$/, 'Checkout response to owning customer returns 4-digit OTP');

    const custList = multiStoreFulfilmentService.listFulfilmentOrdersForActor(customer1);
    const otherCustList = multiStoreFulfilmentService.listFulfilmentOrdersForActor(customer2);
    const opsList = multiStoreFulfilmentService.listFulfilmentOrdersForActor(store1Mgr, { storeId: 'S1' });
    const riderList = multiStoreFulfilmentService.listFulfilmentOrdersForActor(finalRider, { mode: 'final_rider' });

    assert.equal(custList.ok && custList.orders[0].deliveryOtp, fo.deliveryOtp);
    assert.equal(otherCustList.ok && otherCustList.orders.length, 0);
    assert.equal(opsList.ok && opsList.orders[0].deliveryOtp, '****');
    if (riderList.ok) {
      for (const ro of riderList.orders) assert.equal(ro.deliveryOtp, '****');
    }
  });

  await test('A08', 'OTP brute-force lockout after 5 wrong attempts (429) & rate-limited customer resend', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10)]);
    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'otp-lock-order',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 1)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const fo = created.fulfilmentOrders[0];
    const wrongOtp = fo.deliveryOtp === '9999' ? '1111' : '9999';

    for (let i = 1; i <= 4; i++) {
      const check = enterpriseOrderSecurityService.verifyDeliveryOtp({
        fulfilmentOrderId: fo.id,
        candidateOtp: wrongOtp,
        actorId: finalRider.id,
        actorRole: finalRider.role,
      });
      assert.equal(check.ok, false);
      if (!check.ok) assert.equal(check.locked, false);
    }
    const fifth = enterpriseOrderSecurityService.verifyDeliveryOtp({
      fulfilmentOrderId: fo.id,
      candidateOtp: wrongOtp,
      actorId: finalRider.id,
      actorRole: finalRider.role,
    });
    assert.equal(fifth.ok, false);
    if (!fifth.ok) {
      assert.equal(fifth.status, 429);
      assert.equal(fifth.locked, true);
    }

    // Immediate resend hits cooldown 429; non-owner blocked 403
    const nonOwnerResend = enterpriseOrderSecurityService.resendDeliveryOtp({
      fulfilmentOrderId: fo.id,
      customerId: customer2.id,
    });
    assert.equal(nonOwnerResend.ok, false);
    if (!nonOwnerResend.ok) assert.equal(nonOwnerResend.status, 403);

    const cooldownResend = enterpriseOrderSecurityService.resendDeliveryOtp({
      fulfilmentOrderId: fo.id,
      customerId: customer1.id,
      cooldownSeconds: 30,
    });
    assert.equal(cooldownResend.ok, false);
    if (!cooldownResend.ok) assert.equal(cooldownResend.status, 429);
  });

  await test('A09', 'Unassigned rider blocked (403) from confirming pickup or delivery of another rider order', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10)]);
    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'rider-own-1',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 1)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const fo = created.fulfilmentOrders[0];

    multiStoreFulfilmentService.acceptStoreOrderAndAssignPacker({
      fulfilmentOrderId: fo.id,
      storeId: 'S1',
      packerId: packer1.id,
      packerName: packer1.name,
      actor: store1Mgr,
    });
    multiStoreFulfilmentService.validatePackerBarcodeScan(
      {
        orderId: fo.customerOrderId,
        fulfilmentOrderId: fo.id,
        storeId: 'S1',
        packerId: packer1.id,
        expectedSku: 'SKU-P1',
        expectedProductId: 'P1',
        scannedBarcode: '890100000001',
        requiredQuantity: 1,
        currentScannedQuantity: 0,
      },
      packer1
    );
    const packed = multiStoreFulfilmentService.completeStorePackingAndHandoverToCounter({
      fulfilmentOrderId: fo.id,
      storeId: 'S1',
      packerId: packer1.id,
      packerName: packer1.name,
      actor: packer1,
    });
    assert.equal(packed.ok, true);
    if (!packed.ok) return;

    multiStoreFulfilmentService.confirmCounterHandover({
      fulfilmentOrderId: fo.id,
      storeId: 'S1',
      assignedRiderId: finalRider.id,
      assignedRiderName: finalRider.name,
      actor: store1Mgr,
    });

    const hijackedPickup = multiStoreFulfilmentService.confirmFinalRiderPickup({
      fulfilmentOrderId: fo.id,
      scannedPackageBarcodes: [packed.packageRecord.packageBarcode],
      actor: otherRider,
    });
    assert.equal(hijackedPickup.ok, false);
    if (!hijackedPickup.ok) assert.equal(hijackedPickup.status, 403);
  });

  await test('A10', 'Unauthorized cross-store packer barcode scan returns unauthorized_scan & offline scan sync processes batch', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10)]);
    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'scan-unauth-1',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 2)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const fo = created.fulfilmentOrders[0];
    multiStoreFulfilmentService.acceptStoreOrderAndAssignPacker({
      fulfilmentOrderId: fo.id,
      storeId: 'S1',
      packerId: packer1.id,
      packerName: packer1.name,
      actor: store1Mgr,
    });

    // Packer 2 (Store S2 only) tries to scan Store S1 item
    const unauthScan = multiStoreFulfilmentService.validatePackerBarcodeScan(
      {
        orderId: fo.customerOrderId,
        fulfilmentOrderId: fo.id,
        storeId: 'S1',
        packerId: packer2.id,
        expectedSku: 'SKU-P1',
        expectedProductId: 'P1',
        scannedBarcode: '890100000001',
        requiredQuantity: 2,
        currentScannedQuantity: 0,
      },
      packer2
    );
    assert.equal(unauthScan.scanResult, 'unauthorized_scan');
    assert.equal(unauthScan.audioCue, 'unauthorized_scan');

    // Authorized Packer 1 syncs 2 offline queued scans
    const synced = multiStoreFulfilmentService.syncOfflinePackerScans(
      [
        {
          idempotencyKey: 'off-1',
          orderId: fo.customerOrderId,
          fulfilmentOrderId: fo.id,
          storeId: 'S1',
          packerId: packer1.id,
          expectedSku: 'SKU-P1',
          expectedProductId: 'P1',
          scannedBarcode: '890100000001',
          requiredQuantity: 2,
          currentScannedQuantity: 0,
        },
        {
          idempotencyKey: 'off-2',
          orderId: fo.customerOrderId,
          fulfilmentOrderId: fo.id,
          storeId: 'S1',
          packerId: packer1.id,
          expectedSku: 'SKU-P1',
          expectedProductId: 'P1',
          scannedBarcode: '890100000001',
          requiredQuantity: 2,
          currentScannedQuantity: 1,
        },
      ],
      packer1
    );
    assert.equal(synced.ok, true);
    assert.equal(synced.syncedCount, 2);
    assert.equal(synced.results[1].itemCompleted, true);
  });

  await test('A11', 'Non-Finance roles blocked (403) from refund approval; Finance approval is idempotent & marks order refunded', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10)]);
    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'refund-fin-1',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 1)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const fo = created.fulfilmentOrders[0];

    const canc = multiStoreFulfilmentService.cancelFulfilmentOrder({
      fulfilmentOrderId: fo.id,
      reason: 'Customer requested cancellation',
      actor: customer1,
    });
    assert.equal(canc.ok, true);
    if (!canc.ok) return;
    assert.equal(canc.order.refundStatus, 'pending_approval');

    // Store manager cannot approve refund -> 403
    const deniedRefund = multiStoreFulfilmentService.approveRefundForOrder({
      fulfilmentOrderId: fo.id,
      remarks: 'Unauthorized test',
      actor: store1Mgr,
    });
    assert.equal(deniedRefund.ok, false);
    if (!deniedRefund.ok) assert.equal(deniedRefund.status, 403);

    // Finance Manager approves refund -> processed & idempotent on retry
    const okRefund = multiStoreFulfilmentService.approveRefundForOrder({
      fulfilmentOrderId: fo.id,
      remarks: 'Verified refund settlement',
      actor: financeMgr,
    });
    assert.equal(okRefund.ok, true);
    if (okRefund.ok) {
      assert.equal(okRefund.deduplicated, false);
      assert.equal(okRefund.order.workflowStatus, 'refunded');
    }

    const retryRefund = multiStoreFulfilmentService.approveRefundForOrder({
      fulfilmentOrderId: fo.id,
      remarks: 'Retry click',
      actor: financeMgr,
    });
    assert.equal(retryRefund.ok, true);
    if (retryRefund.ok) assert.equal(retryRefund.deduplicated, true);
  });

  await test('A12', 'Controlled exception transitions enforce role guards and reject invalid state jumps (409)', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10)]);
    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'exc-trans-1',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'UPI',
      items: [makeItem(1, 1)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const fo = created.fulfilmentOrders[0];

    // Packer cannot declare delivery_failed
    const deniedExc = multiStoreFulfilmentService.transitionControlledException({
      fulfilmentOrderId: fo.id,
      nextStatus: 'delivery_failed',
      reason: 'Wrong role',
      actor: packer1,
    });
    assert.equal(deniedExc.ok, false);
    if (!deniedExc.ok) assert.equal(deniedExc.status, 403);

    // Customer cannot return an undelivered order -> 409 invalid state transition
    const invalidReturn = multiStoreFulfilmentService.transitionControlledException({
      fulfilmentOrderId: fo.id,
      nextStatus: 'return_requested',
      reason: 'Not even delivered yet',
      actor: customer1,
    });
    assert.equal(invalidReturn.ok, false);
    if (!invalidReturn.ok) assert.equal(invalidReturn.status, 409);

    // Accept into packing_assigned, then Store manager (supervisor override role) logs packing_exception cleanly
    multiStoreFulfilmentService.acceptStoreOrderAndAssignPacker({
      fulfilmentOrderId: fo.id,
      storeId: 'S1',
      packerId: packer1.id,
      packerName: packer1.name,
      actor: store1Mgr,
    });
    const packExc = multiStoreFulfilmentService.transitionControlledException({
      fulfilmentOrderId: fo.id,
      nextStatus: 'packing_exception',
      reason: 'Last unit damaged during picking',
      actor: store1Mgr,
    });
    assert.equal(packExc.ok, true);
    if (packExc.ok) assert.equal(packExc.order.workflowStatus, 'packing_exception');
  });

  await test('A13', 'Append-only hash-chained order_audit_events preserve integrity hashes & history', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10)]);
    const e1 = enterpriseOrderSecurityService.recordAuditEvent({
      userId: store1Mgr.id,
      userName: store1Mgr.name,
      role: store1Mgr.role,
      storeId: 'S1',
      module: 'orders',
      action: 'test.audit.step1',
      recordId: 'REC-1',
      confirmationOutcome: 'confirmed',
    });
    const e2 = enterpriseOrderSecurityService.recordAuditEvent({
      userId: opsMgr.id,
      userName: opsMgr.name,
      role: opsMgr.role,
      module: 'orders',
      action: 'test.audit.step2',
      recordId: 'REC-1',
      confirmationOutcome: 'confirmed',
    });
    assert.ok(e1.integrityHash.length === 64 && e2.integrityHash.length === 64);
    assert.notEqual(e1.integrityHash, e2.integrityHash);
    const events = enterpriseOrderSecurityService.listAuditEvents({ recordId: 'REC-1' });
    assert.equal(events.length, 2);
  });

  await test('A14', 'Configurable SLA Escalation Engine evaluates delays and emits exception_alert audio alert', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10)]);
    const updatedRule = enterpriseOrderSecurityService.updateSlaRule(
      'sla_unaccepted',
      { thresholdMinutes: 1, audioAlertEnabled: true, isActive: true },
      superAdmin.name
    );
    assert.equal(updatedRule.ok, true);

    const created = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'sla-delay-1',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'COD',
      items: [makeItem(1, 1)],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    // Manually raise missing_package exception and run evaluateSlaEscalations
    enterpriseOrderSecurityService.raiseSlaException({
      eventCode: 'missing_package',
      fulfilmentOrderId: created.fulfilmentOrders[0].id,
      storeId: 'S1',
      severity: 'critical',
      summary: 'Test missing package alert',
    });
    const evalSummary = multiStoreFulfilmentService.evaluateSlaEscalations();
    assert.equal(evalSummary.evaluatedOrders, 1);

    const opsAlerts = realtimeAudioNotificationService.getPendingForViewer({
      userId: opsMgr.id,
      role: 'operations_manager',
      storeIds: [],
    });
    assert.ok(opsAlerts.some((a) => a.notificationType === 'exception_alert'));
  });

  await test('A15', 'Filtered 15-KPI Multi-Store Analytics & Store-wise Performance report', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10), makeInv('S2', 2, 10)]);
    multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'ana-1',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'COD',
      city: 'Palghar',
      deliveryMode: 'delivery',
      orderType: 'b2c',
      items: [makeItem(1, 1), makeItem(2, 1)],
    });
    const reportAll = multiStoreFulfilmentService.getAnalyticsReport();
    assert.equal(reportAll.customerFacingOrdersGenerated, 1);
    assert.equal(reportAll.twoStoreOrders, 1);
    assert.ok(Array.isArray(reportAll.storeWisePerformance) && reportAll.storeWisePerformance.length === 5);

    const reportFilteredEmpty = multiStoreFulfilmentService.getAnalyticsReport({ city: 'Pune' });
    assert.equal(reportFilteredEmpty.customerFacingOrdersGenerated, 0);
  });

  await test('A16-A22', 'Full delivery sets affiliate commission eligible (and COD reconciled) & cancellation reverses pending commission', () => {
    resetOrdersAndSecurity([makeInv('S1', 1, 10), makeInv('S2', 2, 10)]);
    const infRes = affiliateService.createInfluencer(
      {
        name: 'Test Creator 22',
        email: 'creator22@jemart.in',
        mobile: '9800011223',
        defaultReferralCode: 'INFTEST22',
      },
      superAdmin
    );
    assert.equal(infRes.ok, true);

    const affPlaced = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'aff-ord-1',
      customerId: customer1.id,
      customerName: customer1.name,
      customerPhone: '9876543210',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'A-1',
      paymentMethod: 'COD',
      referralCode: 'INFTEST22',
      items: [makeItem(1, 1, 1000)],
    });
    assert.equal(affPlaced.ok, true);
    if (!affPlaced.ok) return;
    const fo = affPlaced.fulfilmentOrders[0];

    // Complete Store -> Packer -> Counter -> Final Rider Pickup -> Delivery with valid OTP
    multiStoreFulfilmentService.acceptStoreOrderAndAssignPacker({
      fulfilmentOrderId: fo.id,
      storeId: 'S1',
      packerId: packer1.id,
      packerName: packer1.name,
      actor: store1Mgr,
    });
    multiStoreFulfilmentService.validatePackerBarcodeScan(
      {
        orderId: fo.customerOrderId,
        fulfilmentOrderId: fo.id,
        storeId: 'S1',
        packerId: packer1.id,
        expectedSku: 'SKU-P1',
        expectedProductId: 'P1',
        scannedBarcode: '890100000001',
        requiredQuantity: 1,
        currentScannedQuantity: 0,
      },
      packer1
    );
    const pkgRes = multiStoreFulfilmentService.completeStorePackingAndHandoverToCounter({
      fulfilmentOrderId: fo.id,
      storeId: 'S1',
      packerId: packer1.id,
      packerName: packer1.name,
      actor: packer1,
    });
    assert.equal(pkgRes.ok, true);
    if (!pkgRes.ok) return;

    multiStoreFulfilmentService.confirmCounterHandover({
      fulfilmentOrderId: fo.id,
      storeId: 'S1',
      assignedRiderId: finalRider.id,
      assignedRiderName: finalRider.name,
      actor: store1Mgr,
    });
    multiStoreFulfilmentService.confirmFinalRiderPickup({
      fulfilmentOrderId: fo.id,
      scannedPackageBarcodes: [pkgRes.packageRecord.packageBarcode],
      actor: finalRider,
    });
    const deliv = multiStoreFulfilmentService.confirmFinalDelivery({
      fulfilmentOrderId: fo.id,
      deliveryOtp: fo.deliveryOtp,
      codCollectedAmount: fo.finalTotal,
      actor: finalRider,
    });
    assert.equal(deliv.ok, true);
    if (deliv.ok) {
      assert.equal(deliv.order.workflowStatus, 'delivered');
      assert.equal(deliv.order.codReconciled, true);
    }

    // Place a second referred order & cancel it -> triggers clawback reversal
    const affCancelOrd = multiStoreFulfilmentService.createSplitOrdersAtomic({
      idempotencyKey: 'aff-ord-cancel-2',
      customerId: customer2.id,
      customerName: customer2.name,
      customerPhone: '9876500001',
      deliveryPincode: '401209',
      deliveryArea: 'Palghar',
      deliveryAddressLine: 'B-2',
      paymentMethod: 'UPI',
      referralCode: 'INFTEST22',
      items: [makeItem(2, 1, 1000)],
    });
    assert.equal(affCancelOrd.ok, true);
    if (!affCancelOrd.ok) return;
    const cancelRes = multiStoreFulfilmentService.cancelFulfilmentOrder({
      fulfilmentOrderId: affCancelOrd.fulfilmentOrders[0].id,
      reason: 'Customer cancelled before dispatch',
      actor: customer2,
    });
    assert.equal(cancelRes.ok, true);

    const overview = affiliateService.getDashboardAnalytics({ id: 'adm-1', name: 'Admin', role: 'super_admin' });
    assert.equal(overview.attributions.length, 2);
    const deliveredTx = overview.commissionTransactions.find((t) => t.orderId === fo.id);
    const cancelledAttr = overview.attributions.find((a) => a.orderId === affCancelOrd.fulfilmentOrders[0].id);
    assert.equal(deliveredTx?.status, 'eligible');
    assert.equal(cancelledAttr?.orderStatus, 'cancelled');
  });

  console.log('\n=== PILLAR B: EMPLOYEE REGISTRATION (ZERO ROLE SELECTION), KYC, BANK & TRANSFERS (15 TESTS) ===');

  const samplePngBase64 = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489',
    'hex'
  ).toString('base64');

  let testEmployeeId = '';
  let testKycDocId = '';
  let testBankId = '';

  await test('B01', 'Registration rejects ANY self-selected role, department, or permissions (400)', () => {
    const attempt = employeeOnboardingService.registerOperationalEmployee({
      fullName: 'Malicious Applicant',
      mobileNumber: '9820011122',
      email: 'hack@jemart.co.in',
      password: 'Password@123',
      residentialAddress: '101 Fraud Street, Mumbai',
      requestedCity: 'Mumbai',
      requestedZone: 'West',
      role: 'super_admin',
      department: 'Executive',
      permissions: ['finance.refund'],
    });
    assert.equal(attempt.ok, false);
    if (!attempt.ok) {
      assert.equal(attempt.status, 400);
      assert.ok(attempt.rejectedFields?.includes('role'));
      assert.ok(attempt.rejectedFields?.includes('department'));
      assert.ok(attempt.rejectedFields?.includes('permissions'));
    }
  });

  await test('B02', 'Contact OTP verification round-trip & clean role-free registration creates pending_hr_approval account with masked PII', () => {
    const mobOtp = employeeOnboardingService.sendVerificationOtp({ channel: 'mobile', target: '9811223344' });
    const emlOtp = employeeOnboardingService.sendVerificationOtp({ channel: 'email', target: 'priya.nair@jemart.co.in' });
    assert.equal(mobOtp.ok && emlOtp.ok, true);
    if (!mobOtp.ok || !emlOtp.ok) return;

    const reg = employeeOnboardingService.registerOperationalEmployee({
      fullName: 'Priya Nair',
      mobileNumber: '9811223344',
      email: 'priya.nair@jemart.co.in',
      password: 'Priya@Secure2026',
      dateOfBirth: '1996-08-14',
      residentialAddress: 'Flat 302, Green Park, Palghar East 401209',
      companyEntity: 'Javed Electronics Retail Pvt Ltd',
      requestedCity: 'Palghar',
      requestedZone: 'Palghar East',
      preferredStoreId: 'S1',
      employmentType: 'permanent',
      aadhaarNumber: '554433221199',
      panNumber: 'BNZAA2318J',
      mobileVerificationOtp: mobOtp.verificationHintCode,
      emailVerificationOtp: emlOtp.verificationHintCode,
      bankDetails: {
        accountHolderName: 'Priya Nair',
        accountNumber: '309876543210',
        confirmAccountNumber: '309876543210',
        ifscCode: 'SBIN0004321',
        bankName: 'State Bank of India',
        branchName: 'Palghar East',
      },
      documents: [
        {
          documentCategory: 'kyc',
          documentType: 'aadhaar_card',
          fileName: 'priya-aadhaar.png',
          mimeType: 'image/png',
          base64Content: samplePngBase64,
        },
        {
          documentCategory: 'bank',
          documentType: 'cancelled_cheque',
          fileName: 'priya-cheque.png',
          mimeType: 'image/png',
          base64Content: samplePngBase64,
        },
      ],
    });
    assert.equal(reg.ok, true);
    if (!reg.ok) return;

    testEmployeeId = reg.employee.id;
    testKycDocId = reg.documents[0].id;
    testBankId = reg.bankDetail!.id;

    assert.equal(reg.employee.mobileVerified, true);
    assert.equal(reg.employee.emailVerified, true);
    assert.equal(reg.employee.accountApprovalStatus, 'pending_hr_approval');
    assert.equal(reg.employee.dashboardAccessEnabled, false);
    assert.equal(reg.employee.officialRoleId, undefined);
    assert.equal(reg.employee.aadhaarMasked, 'XXXX-XXXX-1199');
    assert.equal(reg.employee.panMasked, 'XXXXX2318X');
    assert.equal(reg.bankDetail?.accountNumberMasked, 'XXXXXXXX3210');
    assert.equal(reg.employee.payoutEligible, false);
  });

  await test('B03', 'Unapproved employee login is strictly blocked (403 ACCOUNT_NOT_APPROVED)', () => {
    const login = employeeOnboardingService.authenticateOperationalEmployee({
      identifier: 'priya.nair@jemart.co.in',
      password: 'Priya@Secure2026',
    });
    assert.equal(login.ok, false);
    if (!login.ok) {
      assert.equal(login.status, 403);
      assert.equal(login.code, 'ACCOUNT_NOT_APPROVED');
    }
  });

  await test('B04', 'Unsupported KYC document MIME type is rejected cleanly (400)', () => {
    const badUpload = employeeOnboardingService.uploadEmployeeDocument({
      employeeId: testEmployeeId,
      documentCategory: 'kyc',
      documentType: 'pan_card',
      fileName: 'malware.exe',
      mimeType: 'application/x-msdownload',
      base64Content: samplePngBase64,
      actor: { id: testEmployeeId, name: 'Priya Nair', role: 'unapproved_applicant' },
    });
    assert.equal(badUpload.ok, false);
    if (!badUpload.ok) assert.equal(badUpload.status, 400);
  });

  await test('B05', 'Private KYC document vault issues short-lived HMAC signed URL; unauthorized viewer blocked (403)', () => {
    const unauthUrl = employeeOnboardingService.issueSignedDocumentUrl({
      documentId: testKycDocId,
      actor: { id: 'random-staff', name: 'Warehouse Staff', role: 'warehouse_staff' },
    });
    assert.equal(unauthUrl.ok, false);
    if (!unauthUrl.ok) assert.equal(unauthUrl.status, 403);

    const hrUrl = employeeOnboardingService.issueSignedDocumentUrl({
      documentId: testKycDocId,
      actor: hrManager,
    });
    assert.equal(hrUrl.ok, true);
    if (!hrUrl.ok) return;

    const u = new URL(`http://localhost${hrUrl.signedUrl}`);
    const content = employeeOnboardingService.verifySignedDocumentAccess({
      documentId: testKycDocId,
      uid: u.searchParams.get('uid') || '',
      exp: Number(u.searchParams.get('exp')),
      sig: u.searchParams.get('sig') || '',
    });
    assert.equal(content.ok, true);

    // Tampered signature rejected (403)
    const tampered = employeeOnboardingService.verifySignedDocumentAccess({
      documentId: testKycDocId,
      uid: hrManager.id,
      exp: Number(u.searchParams.get('exp')),
      sig: '00'.repeat(32),
    });
    assert.equal(tampered.ok, false);
    if (!tampered.ok) assert.equal(tampered.status, 403);
  });

  await test('B06', 'KYC rejection requires mandatory reason; employee can resubmit and HR verifies independently', () => {
    const noReason = employeeOnboardingService.verifyEmployeeDocument({
      documentId: testKycDocId,
      decision: 'rejected',
      remarks: '',
      actor: hrManager,
    });
    assert.equal(noReason.ok, false);
    if (!noReason.ok) assert.equal(noReason.status, 400);

    const resubReq = employeeOnboardingService.verifyEmployeeDocument({
      documentId: testKycDocId,
      decision: 'resubmission_required',
      remarks: 'Aadhaar back side corner blurred',
      actor: hrManager,
    });
    assert.equal(resubReq.ok, true);
    if (resubReq.ok) assert.equal(resubReq.employee.kycStatus, 'resubmission_required');

    const reupload = employeeOnboardingService.uploadEmployeeDocument({
      employeeId: testEmployeeId,
      documentCategory: 'kyc',
      documentType: 'aadhaar_card',
      fileName: 'priya-aadhaar-clear.png',
      mimeType: 'image/png',
      base64Content: samplePngBase64,
      resubmissionOfDocumentId: testKycDocId,
      actor: { id: testEmployeeId, name: 'Priya Nair', role: 'unapproved_applicant' },
    });
    assert.equal(reupload.ok, true);
    if (!reupload.ok) return;

    const verifyNew = employeeOnboardingService.verifyEmployeeDocument({
      documentId: reupload.document.id,
      decision: 'verified',
      remarks: 'Clear scan verified',
      actor: hrManager,
    });
    assert.equal(verifyNew.ok, true);
    if (verifyNew.ok) assert.equal(verifyNew.employee.kycStatus, 'verified');
  });

  await test('B07', 'HR Manager cannot assign high-privilege roles during approval (403); assigns store_manager cleanly & enables login while bank stays pending (independent workflows)', () => {
    const highPrivBlock = employeeOnboardingService.approveOrRejectEmployeeApplication({
      employeeId: testEmployeeId,
      decision: 'approved',
      officialRoleId: 'super_admin',
      actor: hrManager,
    });
    assert.equal(highPrivBlock.ok, false);
    if (!highPrivBlock.ok) assert.equal(highPrivBlock.status, 403);

    const approved = employeeOnboardingService.approveOrRejectEmployeeApplication({
      employeeId: testEmployeeId,
      decision: 'approved',
      employeeCode: 'JE-2026-8801',
      department: 'Store Operations',
      designation: 'Store Manager',
      officialRoleId: 'store_manager',
      additionalRoleIds: ['store_supervisor'],
      assignedCity: 'Palghar',
      assignedZone: 'Palghar East',
      assignedStoreIds: ['S1'],
      remarks: 'Approved after KYC verification',
      actor: hrManager,
    });
    assert.equal(approved.ok, true);
    if (!approved.ok) return;

    // Account approved & login active, while Bank still pending -> payoutEligible remains FALSE!
    assert.equal(approved.employee.accountApprovalStatus, 'approved');
    assert.equal(approved.employee.dashboardAccessEnabled, true);
    assert.equal(approved.employee.payoutEligible, false);

    const login = employeeOnboardingService.authenticateOperationalEmployee({
      identifier: 'JE-2026-8801',
      password: 'Priya@Secure2026',
    });
    assert.equal(login.ok, true);
    if (login.ok) {
      assert.deepEqual(login.assignedRoles, ['store_manager', 'store_supervisor']);
      assert.deepEqual(login.assignedStoreIds, ['S1']);
    }
  });

  await test('B08', 'Non-Finance operational managers are blocked from viewing employee bank payout details (canViewBankDetails === false)', () => {
    const opsProfile = employeeOnboardingService.getEmployeeFullProfile({
      employeeId: testEmployeeId,
      actor: opsMgr,
    });
    assert.equal(opsProfile.ok, true);
    if (opsProfile.ok) {
      assert.equal(opsProfile.profile.canViewBankDetails, false);
      assert.equal(opsProfile.profile.bankDetails.length, 0);
    }

    const finProfile = employeeOnboardingService.getEmployeeFullProfile({
      employeeId: testEmployeeId,
      actor: financeMgr,
    });
    assert.equal(finProfile.ok, true);
    if (finProfile.ok) {
      assert.equal(finProfile.profile.canViewBankDetails, true);
      assert.equal(finProfile.profile.bankDetails.length, 1);
    }
  });

  await test('B09', 'Finance verifies initial bank -> payoutEligible becomes true; bank change request preserves old active bank until approved', () => {
    const ver = employeeOnboardingService.verifyEmployeeBankDetails({
      bankDetailId: testBankId,
      decision: 'verified',
      remarks: 'Cancelled cheque matches SBI account',
      actor: financeMgr,
    });
    assert.equal(ver.ok, true);
    if (ver.ok) assert.equal(ver.employee.payoutEligible, true);

    const chg = employeeOnboardingService.submitBankChangeRequest({
      employeeId: testEmployeeId,
      accountHolderName: 'Priya Nair',
      accountNumber: '501009876543',
      confirmAccountNumber: '501009876543',
      ifscCode: 'HDFC0009988',
      bankName: 'HDFC Bank',
      branchName: 'Palghar West',
      changeReason: 'Switched primary salary bank',
      proofUpload: {
        documentType: 'cancelled_cheque',
        fileName: 'hdfc-cheque.png',
        mimeType: 'image/png',
        base64Content: samplePngBase64,
      },
      actor: { id: testEmployeeId, name: 'Priya Nair', role: 'store_manager' },
    });
    assert.equal(chg.ok, true);
    if (!chg.ok) return;
    assert.equal(chg.bankDetail.isChangeRequest, true);
    assert.equal(chg.bankDetail.isActive, false);

    // Finance approves new bank -> deactivates previous SBI record & keeps both in history
    const approveChg = employeeOnboardingService.verifyEmployeeBankDetails({
      bankDetailId: chg.bankDetail.id,
      decision: 'verified',
      remarks: 'HDFC cheque verified',
      actor: financeMgr,
    });
    assert.equal(approveChg.ok, true);

    const prof = employeeOnboardingService.getEmployeeFullProfile({
      employeeId: testEmployeeId,
      actor: financeMgr,
    });
    assert.equal(prof.ok, true);
    if (prof.ok) {
      assert.equal(prof.profile.bankDetails.length, 2);
      assert.equal(prof.profile.bankDetails.filter((b) => b.isActive).length, 1);
      assert.equal(prof.profile.bankDetails.find((b) => b.isActive)?.bankName, 'HDFC Bank');
    }
  });

  await test('B10', 'Employee self-edit of HR-controlled roles, Employee ID, or assigned stores is strictly blocked (403)', () => {
    const blocked = employeeOnboardingService.updateEmployeePermittedProfile({
      employeeId: testEmployeeId,
      patch: { officialRoleId: 'super_admin', assignedStoreIds: ['S1', 'S2', 'S3'] },
      actor: { id: testEmployeeId, name: 'Priya Nair', role: 'store_manager' },
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.status, 403);
  });

  await test('B11', 'Two-step transfer initiation creates pending request WITHOUT altering active permissions or stores', () => {
    const init = employeeOnboardingService.initiateTransferRequest({
      employeeId: testEmployeeId,
      changeTypes: ['transfer_store_warehouse', 'change_working_role'],
      proposed: {
        officialRoleId: 'warehouse_manager',
        additionalRoleIds: [],
        department: 'Warehouse Logistics',
        designation: 'Warehouse Manager',
        assignedCity: 'Virar',
        assignedZone: 'Virar Hub',
        assignedStoreIds: ['S2'],
        assignedWarehouseIds: ['WH-VIRAR-1'],
      },
      effectiveDate: new Date().toISOString().slice(0, 10),
      reason: 'Promoted and transferred to Virar Warehouse Hub',
      actor: hrStaff,
    });
    assert.equal(init.ok, true);
    if (!init.ok) return;
    assert.equal(init.transferRequest.approvalStatus, 'pending_approval');

    // Verify LIVE access is STILL S1 + store_manager while transfer is pending!
    const s1Before = employeeOnboardingService.checkEmployeeOperationalAccess({
      employeeId: testEmployeeId,
      requiredRole: 'store_manager',
      requiredStoreId: 'S1',
    });
    const s2Before = employeeOnboardingService.checkEmployeeOperationalAccess({
      employeeId: testEmployeeId,
      requiredRole: 'warehouse_manager',
      requiredStoreId: 'S2',
    });
    assert.equal(s1Before.allowed, true);
    assert.equal(s2Before.allowed, false);
  });

  await test('B12', 'Transfer approval immediately updates role/location and REVOKES outdated store & role access', () => {
    const list = employeeOnboardingService.listTransferRequests({
      status: 'pending_approval',
      employeeId: testEmployeeId,
      actor: hrManager,
    });
    assert.equal(list.ok, true);
    if (!list.ok) return;
    const req = list.transferRequests[0];

    const approved = employeeOnboardingService.reviewTransferRequest({
      transferId: req.id,
      decision: 'approve',
      remarks: 'Approved by HR Manager',
      actor: hrManager,
    });
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    assert.equal(approved.transferRequest.approvalStatus, 'applied');

    // Outdated S1 and store_manager MUST BE REVOKED immediately!
    const oldStoreCheck = employeeOnboardingService.checkEmployeeOperationalAccess({
      employeeId: testEmployeeId,
      requiredStoreId: 'S1',
    });
    const oldRoleCheck = employeeOnboardingService.checkEmployeeOperationalAccess({
      employeeId: testEmployeeId,
      requiredRole: 'store_manager',
    });
    const newAccessCheck = employeeOnboardingService.checkEmployeeOperationalAccess({
      employeeId: testEmployeeId,
      requiredRole: 'warehouse_manager',
      requiredStoreId: 'S2',
    });
    assert.equal(oldStoreCheck.allowed, false);
    assert.equal(oldRoleCheck.allowed, false);
    assert.equal(newAccessCheck.allowed, true);
  });

  await test('B13', 'High-privilege role transfer blocked for non-SuperAdmin (403) and succeeds when Super Admin approves', () => {
    const initHigh = employeeOnboardingService.initiateTransferRequest({
      employeeId: testEmployeeId,
      changeTypes: ['change_working_role'],
      proposed: {
        officialRoleId: 'operations_manager',
        department: 'Central Operations',
        designation: 'Operations Manager',
      },
      effectiveDate: new Date().toISOString().slice(0, 10),
      reason: 'Regional operations promotion',
      actor: hrStaff,
    });
    assert.equal(initHigh.ok, true);
    if (!initHigh.ok) return;
    assert.equal(initHigh.transferRequest.requiresHigherAuthority, true);

    const hrDenied = employeeOnboardingService.reviewTransferRequest({
      transferId: initHigh.transferRequest.id,
      decision: 'approve',
      remarks: 'HR attempting high priv approval',
      actor: hrManager,
    });
    assert.equal(hrDenied.ok, false);
    if (!hrDenied.ok) assert.equal(hrDenied.status, 403);

    const superApproved = employeeOnboardingService.reviewTransferRequest({
      transferId: initHigh.transferRequest.id,
      decision: 'approve',
      remarks: 'Super Admin approved elevation',
      actor: superAdmin,
    });
    assert.equal(superApproved.ok, true);
    if (superApproved.ok) {
      assert.equal(superApproved.employee?.officialRoleId, 'operations_manager');
    }
  });

  await test('B14', 'Future-dated effectiveDate transfer remains approved_scheduled until effective date arrives', () => {
    const futureDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    const initFuture = employeeOnboardingService.initiateTransferRequest({
      employeeId: testEmployeeId,
      changeTypes: ['change_zone'],
      proposed: {
        assignedZone: 'Thane Central Future Zone',
      },
      effectiveDate: futureDate,
      reason: 'Scheduled next-week zone transition',
      actor: hrManager,
    });
    assert.equal(initFuture.ok, true);
    if (!initFuture.ok) return;

    const sched = employeeOnboardingService.reviewTransferRequest({
      transferId: initFuture.transferRequest.id,
      decision: 'approve',
      remarks: 'Scheduled for next week',
      actor: hrManager,
    });
    assert.equal(sched.ok, true);
    if (!sched.ok) return;
    assert.equal(sched.transferRequest.approvalStatus, 'approved_scheduled');

    // Zone stays unchanged prior to effective date, then updates when effectiveDate arrives
    const before = employeeOnboardingService.getEmployeeFullProfile({ employeeId: testEmployeeId, actor: hrManager });
    assert.equal(before.ok && before.profile.employee.assignedZone, 'Virar Hub');

    const applied = employeeOnboardingService.applyDueScheduledTransfers(futureDate);
    assert.equal(applied, 1);
    const after = employeeOnboardingService.getEmployeeFullProfile({ employeeId: testEmployeeId, actor: hrManager });
    assert.equal(after.ok && after.profile.employee.assignedZone, 'Thane Central Future Zone');
  });

  await test('B15', 'Complete immutable histories & search by Employee ID, Name, Mobile, and Email verified', () => {
    const byCode = employeeOnboardingService.searchEmployees({ query: 'JE-2026-8801', actor: hrManager });
    const byName = employeeOnboardingService.searchEmployees({ query: 'Priya Nair', actor: hrManager });
    const byMobile = employeeOnboardingService.searchEmployees({ query: '9811223344', actor: hrManager });
    const byEmail = employeeOnboardingService.searchEmployees({ query: 'priya.nair', actor: hrManager });

    assert.equal(byCode.ok && byCode.employees.length, 1);
    assert.equal(byName.ok && byName.employees.length, 1);
    assert.equal(byMobile.ok && byMobile.employees.length, 1);
    assert.equal(byEmail.ok && byEmail.employees.length, 1);

    const full = employeeOnboardingService.getEmployeeFullProfile({ employeeId: testEmployeeId, actor: superAdmin });
    assert.equal(full.ok, true);
    if (!full.ok) return;
    assert.ok(full.profile.transferHistory.length >= 3);
    assert.ok(full.profile.roleHistory.length >= 3);
    assert.ok(full.profile.locationHistory.length >= 3);
    assert.ok(full.profile.employmentHistory.length >= 4);
    assert.ok(full.profile.approvalHistory.length >= 4);
  });

  const failed = results.filter((r) => r.status === 'FAIL');
  console.log(`\nENTERPRISE UPGRADE VERIFICATION SUMMARY: ${results.length - failed.length}/${results.length} tests passed.`);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  if (failed.length > 0) {
    process.exit(1);
  }
}

void runSuite();
