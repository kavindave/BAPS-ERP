# Copyright (c) 2025, shrutiparikh and contributors
# For license information, please see license.txt

import frappe
from frappe.model.document import Document


class BlockOrder(Document):
    def after_insert(self):
        # Set bord_id after name is generated
        self.db_set("bord_id", self.name)
        if self.baps_project:
            sync_bord_id_to_size_list(self.baps_project, self.name)


def sync_bord_id_to_size_list(baps_project, bord_id):
    try:
        size_list = frappe.db.exists("Size List Creation", {"baps_project": baps_project})

        if size_list:
            frappe.db.set_value("Size List Creation", size_list, "order_id", bord_id)
            frappe.logger().info(f"🟢 Updated Size List Creation {size_list} with bord_id {bord_id}")
        else:
            # Create a new Size List Form
            form_name = frappe.model.naming.make_autoname("SLF-.####")
            size_list_form = frappe.new_doc("Size List Form")
            size_list_form.name = form_name
            # If Size List Form has a 'project' field, set it. If not, remove this line.
            if hasattr(size_list_form, 'project'):
                size_list_form.project = baps_project
            size_list_form.insert(ignore_permissions=True)

            # Create Size List Creation
            new_doc = frappe.new_doc("Size List Creation")
            new_doc.baps_project = baps_project
            new_doc.order_id = bord_id
            new_doc.prep_date = frappe.utils.nowdate()
            new_doc.form_number = form_name  # Link to the new Size List Form
            new_doc.insert(ignore_permissions=True)
            frappe.logger().info(f"🟢 Created new Size List Creation for {baps_project} with bord_id {bord_id}")

        frappe.db.commit()

    except Exception as e:
        frappe.log_error(f"❌ sync_bord_id_to_size_list Error: {e}", "Block Order Auto Sync Error")


@frappe.whitelist()
def update_bord_id_in_size_list(docname):
    if not docname or docname.startswith("New"):
        frappe.throw(f"Invalid document name: {docname}. Document must be saved first.")

    if not frappe.db.exists("Block Order", docname):
        frappe.throw(f"Block Order with name '{docname}' does not exist in the database.")

    block_order = frappe.get_doc("Block Order", docname)

    if not block_order.bord_id:  # ✅ FIXED: was lord_id
        frappe.throw(f"Block Order {docname} does not have a BORDID assigned.")

    if not block_order.baps_project:
        frappe.throw("Project is required to sync with Size List Creation.")

    sync_bord_id_to_size_list(block_order.baps_project, block_order.bord_id)


@frappe.whitelist()
def clear_bord_id_in_size_list(docname):
    if not docname or docname.startswith("New"):
        frappe.throw(f"Invalid document name: {docname}. Document must be saved first.")

    if not frappe.db.exists("Block Order", docname):
        frappe.throw(f"Block Order with name '{docname}' does not exist in the database.")

    block_order = frappe.get_doc("Block Order", docname)
    bord_id = block_order.bord_id

    if not bord_id:
        frappe.throw(f"Block Order {docname} does not have a BORDID assigned.")

    try:
        frappe.db.sql("""
            UPDATE `tabSize List Creation`
            SET order_id = NULL
            WHERE order_id = %s
        """, (bord_id,))
        frappe.db.commit()
        frappe.logger().info(f"🟠 Cleared bord_id {bord_id} from Size List Creation")
        frappe.msgprint(f"✅ Block Order {bord_id} cancelled and unlinked from Size List Creation.")
    except Exception as e:
        frappe.log_error(f"❌ clear_bord_id_in_size_list Error: {e}", "Block Order Cancel Error")
        raise