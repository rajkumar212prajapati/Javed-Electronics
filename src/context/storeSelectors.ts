import { useMemo } from 'react';
import { useStore } from './StoreContext';

/**
 * Modular domain-scoped state hooks built on top of StoreContext.
 * Preserves 100% backward compatibility with existing useStore() consumers
 * while allowing feature modules to consume focused domain slices cleanly.
 */

export function useAuthAndRbac() {
  const store = useStore();
  return useMemo(
    () => ({
      currentUser: store.currentUser,
      currentRole: store.currentRole,
      setCurrentRole: store.setCurrentRole,
      isAuthenticated: store.isAuthenticated,
      accounts: store.accounts,
      loginUser: store.loginUser,
      registerCustomer: store.registerCustomer,
      logoutUser: store.logoutUser,
      approveStaffAccountByAdmin: store.approveStaffAccountByAdmin,
      rejectStaffAccountByAdmin: store.rejectStaffAccountByAdmin,
      rbacRoles: store.rbacRoles,
      rbacAuditLogs: store.rbacAuditLogs,
      createRbacRole: store.createRbacRole,
      updateRbacRole: store.updateRbacRole,
      duplicateRbacRole: store.duplicateRbacRole,
      toggleRbacRoleActive: store.toggleRbacRoleActive,
    }),
    [store]
  );
}

export function useBranchAndCatalog() {
  const store = useStore();
  return useMemo(
    () => ({
      outlets: store.outlets,
      activeOutlet: store.activeOutlet,
      activeOutletId: store.activeOutletId,
      setActiveOutletId: store.setActiveOutletId,
      products: store.products,
      categories: store.categories,
      stockMovements: store.stockMovements,
      addProduct: store.addProduct,
      updateProduct: store.updateProduct,
      deleteProduct: store.deleteProduct,
      addCategory: store.addCategory,
      updateCategory: store.updateCategory,
      deleteCategory: store.deleteCategory,
      adjustStock: store.adjustStock,
      searchQuery: store.searchQuery,
      setSearchQuery: store.setSearchQuery,
      selectedCategory: store.selectedCategory,
      setSelectedCategory: store.setSelectedCategory,
    }),
    [store]
  );
}

export function useCartAndCheckout() {
  const store = useStore();
  return useMemo(
    () => ({
      cart: store.cart,
      addToCart: store.addToCart,
      removeFromCart: store.removeFromCart,
      updateCartQuantity: store.updateCartQuantity,
      clearCart: store.clearCart,
      cartSubtotal: store.cartSubtotal,
      cartTotalDiscount: store.cartTotalDiscount,
      cartDeliveryFee: store.cartDeliveryFee,
      cartTaxAmount: store.cartTaxAmount,
      cartGstCalculation: store.cartGstCalculation,
      cartFinalTotal: store.cartFinalTotal,
      appliedCoupon: store.appliedCoupon,
      applyCoupon: store.applyCoupon,
      removeCoupon: store.removeCoupon,
      createOrder: store.createOrder,
      coupons: store.coupons,
      settings: store.settings,
    }),
    [store]
  );
}

export function useOrdersAndFinance() {
  const store = useStore();
  return useMemo(
    () => ({
      orders: store.orders,
      updateOrderStatus: store.updateOrderStatus,
      verifyOrderPayment: store.verifyOrderPayment,
      confirmOrderPayment: store.confirmOrderPayment,
      confirmOrderAcceptance: store.confirmOrderAcceptance,
      requestOrderCancellation: store.requestOrderCancellation,
      cancelOrderOrItems: store.cancelOrderOrItems,
      payoutItems: store.payoutItems,
      financialLedger: store.financialLedger,
      storePayoutRequests: store.storePayoutRequests,
    }),
    [store]
  );
}

export function useWmsAndDispatch() {
  const store = useStore();
  return useMemo(
    () => ({
      wmsWarehouses: store.wmsWarehouses,
      activeWmsWarehouseId: store.activeWmsWarehouseId,
      setActiveWmsWarehouseId: store.setActiveWmsWarehouseId,
      wmsBins: store.wmsBins,
      bulkImportWarehouseBins: store.bulkImportWarehouseBins,
      deliveryPartners: store.deliveryPartners,
      assignDeliveryStaff: store.assignDeliveryStaff,
      assignOrReassignRider: store.assignOrReassignRider,
      stockTransfers: store.stockTransfers,
      requestStockTransfer: store.requestStockTransfer,
      processStockTransfer: store.processStockTransfer,
    }),
    [store]
  );
}
