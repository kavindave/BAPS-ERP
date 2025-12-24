# # Copyright (c) 2025
# # For license information, please see license.txt

import frappe
from frappe.model.document import Document


class DirectCutStone(Document):
    pass
#     # ============================================
#     # 1️⃣ Sync Naming Series → order_id field
#     # ============================================
#     def before_save(self):
#         """
#         Naming series generates: ORDNO-0001
#         We copy this into order_id only once.
#         """
#         if not self.order_id:
#             self.order_id = self.name


# # =========================================================
# # 2️⃣ PLACE ORDER → Update only matching Size List Items
# # =========================================================
# @frappe.whitelist()
# def place_order_and_sync(order_docname):
#     try:
#         doc = frappe.get_doc("Direct Cut Stone", order_docname)

#         # Naming series should be applied
#         doc.save(ignore_permissions=True)
#         order_id = doc.name

#         # Sync order_id field on Direct Cut Stone
#         doc.db_set("order_id", order_id)

#         # Get list of selected stone codes from Direct Cut Stone
#         selected_stones = [row.stone_code for row in doc.direct_cut_stone_details]

#         if not selected_stones:
#             frappe.throw("No stones selected in Direct Cut Stone.")

#         # Find Size List Creation for project
#         size_list_name = frappe.db.get_value(
#             "Size List Creation",
#             {"baps_project": doc.baps_project},
#             "name"
#         )

#         if not size_list_name:
#             frappe.throw("No Size List Creation found for this BAPS Project.")

#         sl = frappe.get_doc("Size List Creation", size_list_name)

#         # Update only the matching child rows
#         for item in sl.size_list:
#             if item.stone_code in selected_stones:
#                 item.db_set("order_id", order_id)

#         sl.save(ignore_permissions=True)

#         # Update status on Direct Cut Stone
#         doc.db_set("status", "Order Placed")

#         frappe.db.commit()
#         frappe.msgprint(f"Order {order_id} synced to Size List successfully.")

#     except Exception as e:
#         frappe.log_error(f"Place Order Error: {e}", "Place Order Error")
#         frappe.throw(f"Error placing order: {e}")


# # =========================================================
# # 3️⃣ CANCEL ORDER → Clear order_id from matched items
# # =========================================================
# @frappe.whitelist()
# def place_order_and_sync(order_docname):
#     try:
#         doc = frappe.get_doc("Direct Cut Stone", order_docname)

#         # ensure naming series applied
#         doc.save(ignore_permissions=True)
#         order_id = doc.name

#         doc.db_set("order_id", order_id)

#         # get selected stones
#         selected_stones = [row.stone_code for row in doc.direct_cut_stone_details]

#         if not selected_stones:
#             frappe.throw("No stones selected.")

#         # find size list
#         size_list_name = frappe.db.get_value(
#             "Size List Creation",
#             {"baps_project": doc.baps_project},
#             "name"
#         )

#         if not size_list_name:
#             frappe.throw("No Size List Creation found for this project.")

#         sl = frappe.get_doc("Size List Creation", size_list_name)

#         # ⭐ UPDATE ONLY MATCHING CHILD ROWS
#         for item in sl.size_list:
#             if item.stone_code in selected_stones:
#                 item.db_set("order_id", order_id)

#         sl.save(ignore_permissions=True)

#         # update status
#         doc.db_set("status", "Order Placed")

#         frappe.db.commit()
#         frappe.msgprint(f"Order {order_id} synced successfully.")

#     except Exception as e:
#         frappe.log_error(f"Error placing order: {e}", "Direct Cut Stone")
#         frappe.throw(f"Error placing order: {e}")



# # =========================================================
# # 4️⃣ GET PUBLISHED STONES
# # =========================================================
# @frappe.whitelist()
# def get_published_stones(baps_project=None):
#     if not baps_project:
#         return []

#     stones = frappe.db.sql("""
#         SELECT
#             item.name AS stone_detail_id,
#             item.stone_code,
#             item.stone_name,
#             item.l1, item.l2,
#             item.b1, item.b2,
#             item.h1, item.h2,
#             item.volume AS size_list_volume,
#             parent.main_part,
#             parent.sub_part
#         FROM `tabSize List Creation Item` item
#         JOIN `tabSize List Creation` parent
#             ON item.parent = parent.name
#         WHERE parent.docstatus IN (0,1)
#             AND parent.baps_project = %s
#         ORDER BY item.stone_code ASC
#     """, (baps_project,), as_dict=True)

#     # Calculate volume if missing
#     for s in stones:
#         if not s.get("size_list_volume"):
#             l = ((s.l1 or 0) + (s.l2 or 0)) / 2
#             b = ((s.b1 or 0) + (s.b2 or 0)) / 2
#             h = ((s.h1 or 0) + (s.h2 or 0)) / 2
#             s["volume"] = round((l * b * h) / 1728, 3)
#         else:
#             s["volume"] = s["size_list_volume"]

#     return stones
