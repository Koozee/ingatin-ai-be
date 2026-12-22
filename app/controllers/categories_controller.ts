import type { HttpContext } from '@adonisjs/core/http'
import { createCategoryValidator } from '#validators/category_validator'

export default class CategoriesController {
  async store({ authUser, request, response }: HttpContext) {
    const payload = await request.validateUsing(createCategoryValidator)

    const exists = authUser.categories.some(
      (category) => category.name.toLowerCase() === payload.name.toLowerCase()
    )
    if (exists) {
      return response.conflict({
        message: 'Kategori dengan nama tersebut sudah ada',
      })
    }

    authUser.categories.push({
      name: payload.name,
      colorHex: payload.colorHex.toUpperCase(),
    })
    await authUser.save()

    return response.created({
      data: authUser.categories,
    })
  }

  async destroy({ authUser, params, response }: HttpContext) {
    const targetName = decodeURIComponent(String(params.name ?? '')).trim()
    const index = authUser.categories.findIndex(
      (category) => category.name.toLowerCase() === targetName.toLowerCase()
    )

    if (index === -1) {
      return response.notFound({
        message: 'Kategori tidak ditemukan',
      })
    }

    authUser.categories.splice(index, 1)
    await authUser.save()

    return response.ok({
      message: 'Kategori berhasil dihapus',
      data: authUser.categories,
    })
  }
}
