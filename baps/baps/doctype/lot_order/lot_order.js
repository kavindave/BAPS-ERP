//==================================================
// Auto-set Selected By (User)
//==================================================
frappe.ui.form.on("Lot Order", {
    onload: function(frm) {
        if (!frm.doc.order_by) {
            frm.set_value("order_by", frappe.session.user);
        }
    }
});

//==================================================
// Invoice after receipt
//==================================================
frappe.ui.form.on('Lot Order', {
    invoice_after_receipt: function(frm) {
        if (frm.doc.invoice_after_receipt) {
            frappe.msgprint({
                title: __("Notice"),
                message: __("This will be handled after payment method."),
                indicator: "orange"
            });
        }
    }
});

// =======================================================
// Workflow Actions — Place Order & Cancel Order
// =======================================================
frappe.ui.form.on("Lot Order", {
    place_order(frm) {
        frappe.confirm(
            "Do you want to place this order?",
            () => {
                frm.save().then(() => {
                    if (!frm.doc.name || frm.doc.name.startsWith("New")) {
                        frappe.throw("Failed to save document. Please try again.");
                        return;
                    }

                    // Use Frappe's built-in workflow handler for real-time UI update
                    frm.workflow_action('Place Order').then(() => {
                        frappe.call({
                            method: "baps.baps.doctype.lot_order.lot_order.update_lord_id_in_size_list",
                            args: {
                                docname: frm.doc.name
                            },
                            freeze: true,
                            freeze_message: "Syncing Size List Creation...",
                            callback: function () {
                                frappe.show_alert({
                                    message: `✅ Order ${frm.doc.name} added to Size List Creation`,
                                    indicator: 'green'
                                });
                                frm.reload_doc(); // Ensures bord_id and workflow_state are in sync
                            }
                        });
                    });
                });
            }
        );
    },

    cancel_order(frm) {
        frappe.confirm(
            "Are you sure you want to cancel this order?",
            () => {
                // Use Frappe's built-in workflow handler
                frm.workflow_action('Cancel Order').then(() => {
                    frappe.call({
                        method: "baps.baps.doctype.lot_order.lot_order.clear_lord_id_in_size_list",
                        args: {
                            docname: frm.doc.name
                        },
                        freeze: true,
                        freeze_message: "Clearing LORD ID...",
                        callback: function () {
                            frappe.show_alert({
                                message: `❌ Order ${frm.doc.name} cancelled — lord_id cleared, stones retained`,
                                indicator: 'orange'
                            });
                            frm.reload_doc(); // Ensures UI reflects 'Cancelled' state
                        }
                    });
                });
            }
        );
    }
});
// =====================================================
// LOT ORDER — FULL EXIT & BACK-BUTTON LOCKDOWN
// =====================================================

let lo_exit_dirty = false;
let lo_force_block = true;

window.history.pushState(null, "", window.location.href);
window.addEventListener("popstate", function () {
    window.history.pushState(null, "", window.location.href);
    lo_show_exit_popup(cur_frm);
});

frappe.ui.form.on("Lot Order", {

    refresh(frm) {
        frm.add_custom_button("Cancel", () => {
            lo_show_exit_popup(frm);
        }).addClass("btn-danger");

        lo_force_block = true;
    },

    "*"(frm) {
        if (frm.is_dirty()) {
            lo_exit_dirty = true;
            lo_force_block = true;
        }
    }
});

frappe.router.on("change", () => {
    if (cur_frm?.doctype === "Lot Order" && lo_force_block) {
        frappe.router.back();
        lo_show_exit_popup(cur_frm);
    }
});

window.addEventListener("beforeunload", function (e) {
    if (lo_force_block) {
        e.preventDefault();
        e.returnValue = "";
    }
});

function lo_show_exit_popup(frm) {

    let d = new frappe.ui.Dialog({
        title: "Leave Page?",
        size: "small",
        fields: [{
            fieldtype: "HTML",
            fieldname: "msg",
            options: `
                <p style="font-size:14px; margin-top:10px;">
                    Are you sure you want to leave this page?
                    <br><br><b>Unsaved changes will be lost.</b>
                </p>
            `
        }],
        primary_action_label: "Yes, Leave",
        primary_action() {

            lo_exit_dirty = false;
            lo_force_block = false;
            d.hide();

            frappe.set_route("Form", "Purchase Material", "new-purchase-material");
        }
    });

    d.set_secondary_action_label("No");
    d.set_secondary_action(() => d.hide());

    d.$wrapper.find(".modal")
        .attr("data-backdrop", "static")
        .attr("data-keyboard", "false");

    d.show();
}
