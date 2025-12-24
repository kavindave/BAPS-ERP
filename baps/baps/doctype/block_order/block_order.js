//==================================================
// Auto-set Selected By (User)
//==================================================
frappe.ui.form.on("Block Order", {
    onload: function(frm) {
        if (!frm.doc.order_by) {
            frm.set_value("order_by", frappe.session.user);
        }
    }
});

//==================================================
// Invoice after receipt
//==================================================
frappe.ui.form.on('Block Order', {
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

//==================================================
// Volume Calculation Warning + Validation
//==================================================
frappe.ui.form.on('Block Order', {
    refresh: function(frm) {
        calculate_volumes(frm);
    },

    validate: function(frm) {
        // Triggered before save – block if any volume is 0
        let invalid_rows = [];
        if (frm.doc.order_detail && frm.doc.order_detail.length > 0) {
            frm.doc.order_detail.forEach(function(row, idx) {
                const vol = frappe.model.get_value(row.doctype, row.name, 'volume') || 0;
                if (vol <= 0) {
                    invalid_rows.push(idx + 1); // 1-based index for user-friendliness
                }
            });
        } else {
            frappe.throw(__('At least one item must be added in Order Detail.'));
        }

        if (invalid_rows.length > 0) {
            let row_list = invalid_rows.join(', ');
            frappe.throw(__('Invalid dimensions (L, B, H) or quantity in Order Detail row(s): {0}. Volume cannot be zero.', [row_list]));
        }
    }
});

// Child table field change handlers
frappe.ui.form.on('block order detail', {
    length: function(frm, cdt, cdn) {
        calculate_volume_and_validate(frm, cdt, cdn);
    },
    breadth: function(frm, cdt, cdn) {
        calculate_volume_and_validate(frm, cdt, cdn);
    },
    height: function(frm, cdt, cdn) {
        calculate_volume_and_validate(frm, cdt, cdn);
    },
    block_quantity: function(frm, cdt, cdn) {
        calculate_volume_and_validate(frm, cdt, cdn);
    }
});

// Helper: Calculate volume and optionally warn if zero
function calculate_volume_and_validate(frm, cdt, cdn) {
    var row = locals[cdt][cdn];
    var length = row.length || 0;
    var breadth = row.breadth || 0;
    var height = row.height || 0;
    var block_quantity = row.block_quantity || 0;

    // All must be > 0 to get a valid volume
    var volume = (length > 0 && breadth > 0 && height > 0 && block_quantity > 0)
        ? length * breadth * height * block_quantity
        : 0;

    frappe.model.set_value(cdt, cdn, 'volume', volume);
}

// Recalculate all on load
function calculate_volumes(frm) {
    if (!frm.doc.order_detail) return;
    frm.doc.order_detail.forEach(function(row) {
        calculate_volume_and_validate(frm, row.doctype, row.name);
    });
}
// =======================================================
// Workflow Actions — Place Order & Cancel Order
// =======================================================
frappe.ui.form.on("Block Order", {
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
                            method: "baps.baps.doctype.block_order.block_order.update_bord_id_in_size_list",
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
                        method: "baps.baps.doctype.block_order.block_order.clear_bord_id_in_size_list",
                        args: {
                            docname: frm.doc.name
                        },
                        freeze: true,
                        freeze_message: "Clearing BORD ID...",
                        callback: function () {
                            frappe.show_alert({
                                message: `❌ Order ${frm.doc.name} cancelled — bord_id cleared, stones retained`,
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
// BLOCK ORDER — FULL EXIT & BACK-BUTTON LOCKDOWN
// =====================================================

let bo_exit_dirty = false;
let bo_force_block = true;

window.history.pushState(null, "", window.location.href);
window.addEventListener("popstate", function () {
    window.history.pushState(null, "", window.location.href);
    bo_show_exit_popup(cur_frm);
});

frappe.ui.form.on("Block Order", {

    refresh(frm) {
        frm.add_custom_button("Cancel", () => {
            bo_show_exit_popup(frm);
        }).addClass("btn-danger");

        bo_force_block = true;
    },

    "*"(frm) {
        if (frm.is_dirty()) {
            bo_exit_dirty = true;
            bo_force_block = true;
        }
    }
});

frappe.router.on("change", () => {
    if (cur_frm?.doctype === "Block Order" && bo_force_block) {
        frappe.router.back();
        bo_show_exit_popup(cur_frm);
    }
});

window.addEventListener("beforeunload", function (e) {
    if (bo_force_block) {
        e.preventDefault();
        e.returnValue = "";
    }
});

function bo_show_exit_popup(frm) {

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

            bo_exit_dirty = false;
            bo_force_block = false;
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
